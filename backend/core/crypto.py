"""AES-256-GCM / Fernet encryption utilities for channel OAuth tokens and Playwright cookies."""

import base64
import hashlib
import json
import os
from typing import Any, Optional

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from backend.core.config import get_settings


class CryptoError(RuntimeError):
    """Raised when encryption or decryption fails."""


def generate_encryption_key() -> str:
    """Generate a new 32-byte URL-safe base64 key suitable for ENCRYPTION_KEY."""
    return base64.urlsafe_b64encode(os.urandom(32)).decode("ascii")


def _derive_aes256_key(raw_key: Optional[str] = None) -> bytes:
    """Normalize ENCRYPTION_KEY (base64 32-byte or arbitrary secret) into exact 32-byte AES-256 key."""
    secret = raw_key or get_settings().encryption_key
    if not secret:
        raise CryptoError("ENCRYPTION_KEY is not configured")

    try:
        decoded = base64.urlsafe_b64decode(secret.encode("ascii"))
        if len(decoded) == 32:
            return decoded
    except Exception:
        pass

    # Fallback: deterministic SHA-256 digest to 32 bytes for arbitrary passphrase strings
    return hashlib.sha256(secret.encode("utf-8")).digest()


def encrypt_json(payload: dict[str, Any] | list[Any], key: Optional[str] = None) -> str:
    """Encrypt a JSON-serializable credential object with AES-256-GCM.

    Returns a compact URL-safe base64 token: `v1:<base64(nonce_12B + ciphertext_and_tag)>`.
    """
    aes_key = _derive_aes256_key(key)
    plaintext = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    nonce = os.urandom(12)
    ciphertext = AESGCM(aes_key).encrypt(nonce, plaintext, None)
    encoded = base64.urlsafe_b64encode(nonce + ciphertext).decode("ascii")
    return f"v1:{encoded}"


def decrypt_json(token: str, key: Optional[str] = None) -> Any:
    """Decrypt a `v1:` AES-256-GCM token back into its original Python dict/list."""
    if not token or not token.startswith("v1:"):
        raise CryptoError("Invalid encrypted credential token format")

    aes_key = _derive_aes256_key(key)
    try:
        raw = base64.urlsafe_b64decode(token[3:].encode("ascii"))
        if len(raw) <= 12:
            raise CryptoError("Encrypted token payload is truncated")
        nonce, ciphertext = raw[:12], raw[12:]
        plaintext = AESGCM(aes_key).decrypt(nonce, ciphertext, None)
        return json.loads(plaintext.decode("utf-8"))
    except CryptoError:
        raise
    except Exception as exc:
        raise CryptoError(f"Failed to decrypt credentials: {exc}") from exc


ENC_ENV_PREFIX = "enc:v1:"


def is_encrypted_secret(value: Optional[str]) -> bool:
    """Return True if a string env value is encrypted with `enc:v1:`."""
    return isinstance(value, str) and value.startswith(ENC_ENV_PREFIX)


def encrypt_secret(value: str, key: Optional[str] = None) -> str:
    """Encrypt a plaintext secret string for storage in `.env` (`enc:v1:...`)."""
    if is_encrypted_secret(value):
        return value
    aes_key = _derive_aes256_key(key)
    nonce = os.urandom(12)
    ciphertext = AESGCM(aes_key).encrypt(nonce, value.encode("utf-8"), None)
    encoded = base64.urlsafe_b64encode(nonce + ciphertext).decode("ascii")
    return f"{ENC_ENV_PREFIX}{encoded}"


def decrypt_secret(value: str, key: Optional[str] = None) -> str:
    """Decrypt an `enc:v1:...` secret string; returns plaintext values unchanged."""
    if not is_encrypted_secret(value):
        return value
    aes_key = _derive_aes256_key(key)
    try:
        raw = base64.urlsafe_b64decode(value[len(ENC_ENV_PREFIX) :].encode("ascii"))
        if len(raw) <= 12:
            raise CryptoError("Encrypted env secret is truncated")
        nonce, ciphertext = raw[:12], raw[12:]
        plaintext = AESGCM(aes_key).decrypt(nonce, ciphertext, None)
        return plaintext.decode("utf-8")
    except CryptoError:
        raise
    except Exception as exc:
        raise CryptoError(f"Failed to decrypt env secret: {exc}") from exc
