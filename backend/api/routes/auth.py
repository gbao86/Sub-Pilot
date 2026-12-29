"""Authentication endpoints: locked register, login, profile + quota, change password, public config."""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from backend.core.auth import (
    attach_user_quota,
    create_access_token,
    get_current_user,
    hash_password,
    is_user_expired,
    verify_password,
)
from backend.core.config import get_settings
from backend.core.database import Database, get_db

router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=6, max_length=128)
    display_name: str = Field(default="", max_length=80)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=6, max_length=128)


@router.get("/public-config")
def get_public_config() -> dict[str, Any]:
    """Return safe public SaaS settings for landing page, Zalo button, and VietQR checkout."""
    settings = get_settings()
    return {
        "allow_public_registration": bool(settings.allow_public_registration),
        "zalo_phone": settings.zalo_phone,
        "vietqr_bank_id": (settings.vietqr_bank_id or "").strip(),
        "vietqr_account_no": (settings.vietqr_account_no or "").strip(),
        "vietqr_account_name": (settings.vietqr_account_name or "").strip(),
    }


@router.post("/register", status_code=201)
def register_user(payload: RegisterRequest, db: Database = Depends(get_db)) -> dict[str, Any]:
    settings = get_settings()
    is_first_user = db.count_users() == 0
    if not is_first_user and not settings.allow_public_registration:
        raise HTTPException(
            status_code=403,
            detail=(
                f"Hệ thống không mở đăng ký tự do. Vui lòng liên hệ Zalo {settings.zalo_phone} "
                "để mua tài khoản."
            ),
        )

    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Email không hợp lệ / Invalid email address")

    if db.get_user_by_email(email):
        raise HTTPException(status_code=409, detail="Email này đã được đăng ký / Email already registered")

    # First registered user becomes admin and automatically claims any legacy unowned rows
    role = "admin" if is_first_user else "user"
    display_name = payload.display_name.strip() or email.split("@")[0]

    created = db.create_user(
        {
            "email": email,
            "display_name": display_name,
            "password_hash": hash_password(payload.password),
            "role": role,
            "is_active": True,
            "plan": "admin" if is_first_user else "trial_1d",
            "expires_at": None,
            "monthly_job_limit": 0 if is_first_user else 15,
        }
    )

    if is_first_user:
        try:
            db.claim_legacy_records(str(created["id"]))
        except Exception:
            pass

    safe = attach_user_quota(created, db)
    token = create_access_token(safe["id"], safe["email"], safe["role"])
    return {"access_token": token, "token_type": "bearer", "user": safe}


@router.post("/login")
def login_user(payload: LoginRequest, db: Database = Depends(get_db)) -> dict[str, Any]:
    email = payload.email.strip().lower()
    user = db.get_user_by_email(email)
    if not user or not verify_password(payload.password, str(user.get("password_hash") or "")):
        raise HTTPException(status_code=401, detail="Sai email hoặc mật khẩu / Invalid email or password")

    zalo = get_settings().zalo_phone
    if user.get("is_active") is False:
        raise HTTPException(
            status_code=403,
            detail=f"Tài khoản đã bị tạm khóa. Vui lòng liên hệ Zalo {zalo} để được hỗ trợ.",
        )
    if is_user_expired(user):
        raise HTTPException(
            status_code=403,
            detail=f"Tài khoản đã hết hạn sử dụng. Vui lòng gia hạn qua Zalo {zalo}.",
        )

    safe = attach_user_quota(user, db)
    token = create_access_token(safe["id"], safe["email"], safe["role"])
    return {"access_token": token, "token_type": "bearer", "user": safe}


@router.get("/me")
def get_me(
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    raw = db.get_user_by_id(current_user["id"]) or current_user
    return attach_user_quota(raw, db)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, str]:
    raw = db.get_user_by_id(current_user["id"])
    if not raw or not verify_password(payload.current_password, str(raw.get("password_hash") or "")):
        raise HTTPException(status_code=400, detail="Mật khẩu hiện tại không đúng.")
    db.update_user(current_user["id"], {"password_hash": hash_password(payload.new_password)})
    return {"status": "ok"}
