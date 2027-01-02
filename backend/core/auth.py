"""Lightweight multi-user authentication: scrypt password hashing + HS256 JWT (zero extra deps)."""

import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import os
import time
from typing import Any, Optional

from fastapi import Depends, Header, HTTPException

from backend.core.config import get_settings
from backend.core.database import Database, get_db

TOKEN_TTL_SECONDS = 14 * 24 * 3600  # 14 days


class AuthError(RuntimeError):
    """Raised when token verification or password hashing fails."""


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    pad = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode(encoded + pad)


def _get_jwt_secret() -> bytes:
    settings = get_settings()
    base = (settings.encryption_key or settings.supabase_service_role_key or "sub-pilot-dev-jwt-secret").strip()
    return hashlib.sha256(f"sub-pilot-jwt:{base}".encode("utf-8")).digest()


def hash_password(password: str) -> str:
    """Hash a plaintext password using scrypt with a random 16-byte salt."""
    salt = os.urandom(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=32)
    return f"scrypt${_b64url_encode(salt)}${_b64url_encode(derived)}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Constant-time verification of a password against a stored scrypt hash."""
    try:
        scheme, salt_b64, hash_b64 = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = _b64url_decode(salt_b64)
        expected = _b64url_decode(hash_b64)
        derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=32)
        return hmac.compare_digest(derived, expected)
    except Exception:
        return False


def create_access_token(user_id: str, email: str, role: str = "user") -> str:
    """Create a signed HS256 JWT for the given user."""
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "iat": now,
        "exp": now + TOKEN_TTL_SECONDS,
    }
    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(_get_jwt_secret(), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> dict[str, Any]:
    """Verify HS256 signature and expiration, returning the JWT payload."""
    parts = (token or "").strip().split(".")
    if len(parts) != 3:
        raise AuthError("Malformed token")
    header_b64, payload_b64, sig_b64 = parts
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = hmac.new(_get_jwt_secret(), signing_input, hashlib.sha256).digest()
    try:
        actual_sig = _b64url_decode(sig_b64)
    except Exception as exc:
        raise AuthError("Invalid token signature encoding") from exc

    if not hmac.compare_digest(expected_sig, actual_sig):
        raise AuthError("Invalid token signature")

    try:
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
        if header.get("alg") != "HS256":
            raise AuthError("Unsupported token algorithm")
    except AuthError:
        raise
    except Exception as exc:
        raise AuthError("Invalid token header") from exc

    try:
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception as exc:
        raise AuthError("Invalid token payload") from exc

    exp = int(payload.get("exp") or 0)
    if exp <= int(time.time()):
        raise AuthError("Token expired")
    if not payload.get("sub"):
        raise AuthError("Token missing subject")
    return payload


def get_month_start_utc_iso() -> str:
    """Return UTC ISO timestamp for the 1st day 00:00:00 of the current month in Asia/Ho_Chi_Minh (UTC+7)."""
    vn_tz = timezone(timedelta(hours=7))
    now_vn = datetime.now(vn_tz)
    month_start_vn = now_vn.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return month_start_vn.astimezone(timezone.utc).isoformat()


def is_user_expired(row: dict[str, Any]) -> bool:
    """Check whether a non-admin user account has passed its expires_at timestamp."""
    if str(row.get("role") or "user") == "admin":
        return False
    raw_exp = row.get("expires_at")
    if not isinstance(raw_exp, str) or not raw_exp.strip():
        return False
    try:
        dt = datetime.fromisoformat(raw_exp.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc) < datetime.now(timezone.utc)
    except Exception:
        return False


def sanitize_user(row: dict[str, Any]) -> dict[str, Any]:
    """Strip password_hash and normalize SaaS plan/expiry/quota fields before returning to clients."""
    role = str(row.get("role") or "user")
    is_admin = role == "admin"
    raw_limit = row.get("monthly_job_limit")
    if raw_limit is None:
        monthly_limit = 0 if is_admin else 100
    else:
        monthly_limit = max(0, int(raw_limit))
    return {
        "id": str(row["id"]),
        "email": str(row["email"]),
        "display_name": str(row.get("display_name") or row["email"].split("@")[0]),
        "role": role,
        "is_active": True if row.get("is_active") is None else bool(row.get("is_active")),
        "plan": str(row.get("plan") or ("admin" if is_admin else "trial_1d")),
        "expires_at": None if is_admin else row.get("expires_at"),
        "monthly_job_limit": 0 if is_admin else monthly_limit,
        "is_expired": is_user_expired(row),
        "created_at": row.get("created_at"),
    }


def attach_user_quota(user_row: dict[str, Any], db: Database) -> dict[str, Any]:
    """Enrich sanitized user profile with live monthly video usage."""
    safe = sanitize_user(user_row)
    used = db.count_user_jobs_since(safe["id"], get_month_start_utc_iso())
    limit = int(safe.get("monthly_job_limit") or 0)
    safe["jobs_used_this_month"] = used
    safe["remaining_jobs"] = None if (safe["role"] == "admin" or limit <= 0) else max(0, limit - used)
    return safe


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    """FastAPI dependency enforcing Bearer JWT authentication + active/expiry checks."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")

    token = authorization.split(" ", 1)[1].strip()
    try:
        payload = decode_access_token(token)
    except AuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc

    user = db.get_user_by_id(str(payload["sub"]))
    if not user:
        raise HTTPException(status_code=401, detail="User account not found")
    if user.get("is_active") is False:
        zalo = get_settings().zalo_phone
        raise HTTPException(
            status_code=403,
            detail=f"Tài khoản đã bị tạm khóa. Vui lòng liên hệ Zalo {zalo} để được hỗ trợ.",
        )
    if is_user_expired(user):
        zalo = get_settings().zalo_phone
        raise HTTPException(
            status_code=403,
            detail=f"Tài khoản đã hết hạn sử dụng. Vui lòng gia hạn qua Zalo {zalo}.",
        )
    return sanitize_user(user)


def require_admin(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    """FastAPI dependency restricting routes to admin accounts."""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user
