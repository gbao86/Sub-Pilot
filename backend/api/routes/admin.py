"""Admin customer account management endpoints (create, extend, lock, reset password, quota)."""

from datetime import datetime, timedelta, timezone
import secrets
import string
from typing import Any, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from backend.core.auth import (
    attach_user_quota,
    hash_password,
    require_admin,
)
from backend.core.database import Database, get_db

router = APIRouter(prefix="/admin", tags=["admin"])


class AdminCreateUserRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    display_name: str = Field(default="", max_length=80)
    password: Optional[str] = Field(default=None, max_length=128)
    plan: str = Field(default="monthly_30d", max_length=40)
    duration_days: int = Field(default=30, ge=0, le=3650)
    monthly_job_limit: int = Field(default=250, ge=0, le=100000)
    role: Literal["user", "admin"] = "user"


class AdminUpdateUserRequest(BaseModel):
    display_name: Optional[str] = Field(default=None, max_length=80)
    is_active: Optional[bool] = None
    plan: Optional[str] = Field(default=None, max_length=40)
    monthly_job_limit: Optional[int] = Field(default=None, ge=0, le=100000)
    expires_at: Optional[str] = None
    clear_expiry: Optional[bool] = None
    extend_days: Optional[int] = Field(default=None, ge=1, le=3650)
    new_password: Optional[str] = Field(default=None, min_length=6, max_length=128)


def _generate_temp_password(length: int = 10) -> str:
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


def _parse_iso_utc(raw: Optional[str]) -> Optional[datetime]:
    if not isinstance(raw, str) or not raw.strip():
        return None
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return None


@router.get("/users")
def admin_list_users(
    _admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.list_users(limit=200)
    return [attach_user_quota(row, db) for row in rows]


@router.post("/users", status_code=201)
def admin_create_user(
    payload: AdminCreateUserRequest,
    _admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Email không hợp lệ.")
    if db.get_user_by_email(email):
        raise HTTPException(status_code=409, detail="Email này đã tồn tại trên hệ thống.")

    plain_password = (payload.password or "").strip()
    if plain_password and len(plain_password) < 6:
        raise HTTPException(status_code=400, detail="Mật khẩu phải có ít nhất 6 ký tự.")
    if not plain_password:
        plain_password = _generate_temp_password(10)

    is_admin_role = payload.role == "admin"
    expires_at_iso: Optional[str] = None
    if not is_admin_role and payload.duration_days > 0:
        expires_at_iso = (datetime.now(timezone.utc) + timedelta(days=payload.duration_days)).isoformat()

    created = db.create_user(
        {
            "email": email,
            "display_name": payload.display_name.strip() or email.split("@")[0],
            "password_hash": hash_password(plain_password),
            "role": payload.role,
            "is_active": True,
            "plan": "admin" if is_admin_role else payload.plan,
            "expires_at": expires_at_iso,
            "monthly_job_limit": 0 if is_admin_role else payload.monthly_job_limit,
        }
    )
    return {
        "user": attach_user_quota(created, db),
        "plain_password": plain_password,
    }


@router.patch("/users/{user_id}")
def admin_update_user(
    user_id: str,
    payload: AdminUpdateUserRequest,
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    existing = db.get_user_by_id(user_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản.")

    if user_id == admin["id"] and payload.is_active is False:
        raise HTTPException(status_code=400, detail="Không thể tự khóa tài khoản admin đang đăng nhập.")

    updates: dict[str, Any] = {}
    if payload.display_name is not None:
        updates["display_name"] = payload.display_name.strip() or existing.get("display_name")
    if payload.is_active is not None:
        updates["is_active"] = payload.is_active
    if payload.plan is not None:
        updates["plan"] = payload.plan
    if payload.monthly_job_limit is not None:
        updates["monthly_job_limit"] = payload.monthly_job_limit
    if payload.new_password is not None:
        updates["password_hash"] = hash_password(payload.new_password)

    if payload.clear_expiry:
        updates["expires_at"] = None
    elif payload.extend_days is not None:
        now_utc = datetime.now(timezone.utc)
        current_exp = _parse_iso_utc(existing.get("expires_at"))
        base = current_exp if (current_exp and current_exp > now_utc) else now_utc
        updates["expires_at"] = (base + timedelta(days=payload.extend_days)).isoformat()
        if payload.is_active is None:
            updates["is_active"] = True
    elif payload.expires_at is not None:
        parsed = _parse_iso_utc(payload.expires_at)
        if parsed is None:
            raise HTTPException(status_code=400, detail="expires_at không hợp lệ.")
        updates["expires_at"] = parsed.isoformat()

    if not updates:
        raise HTTPException(status_code=400, detail="Không có trường nào để cập nhật.")

    updated = db.update_user(user_id, updates)
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản.")
    return attach_user_quota(updated, db)


@router.delete("/users/{user_id}", status_code=204)
def admin_delete_user(
    user_id: str,
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
) -> None:
    if user_id == admin["id"]:
        raise HTTPException(status_code=400, detail="Không thể tự xóa tài khoản admin đang đăng nhập.")
    existing = db.get_user_by_id(user_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản.")
    db.delete_user(user_id)
