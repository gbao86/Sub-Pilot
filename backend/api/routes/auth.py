"""Authentication endpoints: register, login, and current user profile."""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from backend.core.auth import (
    create_access_token,
    get_current_user,
    hash_password,
    sanitize_user,
    verify_password,
)
from backend.core.database import Database, get_db

router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=6, max_length=128)
    display_name: str = Field(default="", max_length=80)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)


@router.post("/register", status_code=201)
def register_user(payload: RegisterRequest, db: Database = Depends(get_db)) -> dict[str, Any]:
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Email không hợp lệ / Invalid email address")

    if db.get_user_by_email(email):
        raise HTTPException(status_code=409, detail="Email này đã được đăng ký / Email already registered")

    # First registered user becomes admin and automatically claims any legacy unowned rows
    is_first_user = db.count_users() == 0
    role = "admin" if is_first_user else "user"
    display_name = payload.display_name.strip() or email.split("@")[0]

    created = db.create_user(
        {
            "email": email,
            "display_name": display_name,
            "password_hash": hash_password(payload.password),
            "role": role,
        }
    )

    if is_first_user:
        try:
            db.claim_legacy_records(str(created["id"]))
        except Exception:
            pass

    safe = sanitize_user(created)
    token = create_access_token(safe["id"], safe["email"], safe["role"])
    return {"access_token": token, "token_type": "bearer", "user": safe}


@router.post("/login")
def login_user(payload: LoginRequest, db: Database = Depends(get_db)) -> dict[str, Any]:
    email = payload.email.strip().lower()
    user = db.get_user_by_email(email)
    if not user or not verify_password(payload.password, str(user.get("password_hash") or "")):
        raise HTTPException(status_code=401, detail="Sai email hoặc mật khẩu / Invalid email or password")

    safe = sanitize_user(user)
    token = create_access_token(safe["id"], safe["email"], safe["role"])
    return {"access_token": token, "token_type": "bearer", "user": safe}


@router.get("/me")
def get_me(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return current_user
