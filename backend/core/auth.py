"""Lightweight multi-user authentication: scrypt password hashing + HS256 JWT (zero extra deps)."""

import base64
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
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception as exc:
        raise AuthError("Invalid token payload") from exc

    exp = int(payload.get("exp") or 0)
    if exp <= int(time.time()):
        raise AuthError("Token expired")
    if not payload.get("sub"):
        raise AuthError("Token missing subject")
    return payload


def sanitize_user(row: dict[str, Any]) -> dict[str, Any]:
    """Strip password_hash before returning user info to clients."""
    return {
        "id": str(row["id"]),
        "email": str(row["email"]),
        "display_name": str(row.get("display_name") or row["email"].split("@")[0]),
        "role": str(row.get("role") or "user"),
        "created_at": row.get("created_at"),
    }


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    """FastAPI dependency enforcing Bearer JWT authentication."""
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
    return sanitize_user(user)
