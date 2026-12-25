"""CLI tool to encrypt/decrypt sensitive keys in `.env` using AES-256-GCM (`enc:v1:...`).

Usage:
    python -m backend.scripts.env_crypto status
    python -m backend.scripts.env_crypto encrypt
    python -m backend.scripts.env_crypto decrypt
"""

import argparse
import os
from pathlib import Path
import sys
from typing import Optional

from backend.core.crypto import (
    decrypt_secret,
    encrypt_secret,
    generate_encryption_key,
    is_encrypted_secret,
)

SENSITIVE_ENV_KEYS: tuple[str, ...] = (
    "SUPABASE_SERVICE_ROLE_KEY",
    "S3_ACCESS_KEY_ID",
    "S3_SECRET_ACCESS_KEY",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "GROQ_API_KEY",
    "GEMINI_API_KEY",
    "TIKTOK_CLIENT_SECRET",
    "TELEGRAM_BOT_TOKEN",
)


def _parse_env_line(line: str) -> tuple[Optional[str], Optional[str]]:
    stripped = line.strip()
    if not stripped or stripped.startswith("#") or "=" not in stripped:
        return None, None
    key, value = stripped.split("=", 1)
    return key.strip(), value.strip()


def _resolve_master_key(lines: list[str], create_if_missing: bool = False) -> tuple[str, list[str], bool]:
    """Read ENCRYPTION_KEY from OS env or `.env`; optionally generate one in `.env`."""
    env_master = os.getenv("ENCRYPTION_KEY")
    if env_master:
        return env_master.strip(), lines, False

    for idx, line in enumerate(lines):
        k, v = _parse_env_line(line)
        if k == "ENCRYPTION_KEY":
            if v:
                return v, lines, False
            if create_if_missing:
                new_key = generate_encryption_key()
                updated = list(lines)
                updated[idx] = f"ENCRYPTION_KEY={new_key}"
                return new_key, updated, True

    if create_if_missing:
        new_key = generate_encryption_key()
        return new_key, list(lines) + ["", f"ENCRYPTION_KEY={new_key}"], True

    raise RuntimeError(
        "ENCRYPTION_KEY is not set in OS environment or .env. Run `encrypt` to generate one."
    )


def encrypt_env_file(env_path: Path) -> tuple[int, bool]:
    """Encrypt all non-empty sensitive keys in `env_path` in-place.

    Returns (encrypted_count, generated_new_master_key).
    """
    lines = env_path.read_text(encoding="utf-8").splitlines()
    master_key, updated_lines, generated = _resolve_master_key(lines, create_if_missing=True)

    encrypted_count = 0
    for idx, line in enumerate(updated_lines):
        k, v = _parse_env_line(line)
        if k in SENSITIVE_ENV_KEYS and v and not is_encrypted_secret(v):
            updated_lines[idx] = f"{k}={encrypt_secret(v, key=master_key)}"
            encrypted_count += 1

    env_path.write_text("\n".join(updated_lines) + "\n", encoding="utf-8")
    return encrypted_count, generated


def decrypt_env_file(env_path: Path) -> int:
    """Decrypt all `enc:v1:...` sensitive keys in `env_path` back to plaintext."""
    lines = env_path.read_text(encoding="utf-8").splitlines()
    master_key, updated_lines, _ = _resolve_master_key(lines, create_if_missing=False)

    decrypted_count = 0
    for idx, line in enumerate(updated_lines):
        k, v = _parse_env_line(line)
        if k in SENSITIVE_ENV_KEYS and v and is_encrypted_secret(v):
            updated_lines[idx] = f"{k}={decrypt_secret(v, key=master_key)}"
            decrypted_count += 1

    env_path.write_text("\n".join(updated_lines) + "\n", encoding="utf-8")
    return decrypted_count


def env_status(env_path: Path) -> dict[str, str]:
    """Inspect encryption status of each sensitive key without exposing values."""
    lines = env_path.read_text(encoding="utf-8").splitlines()
    values: dict[str, str] = {}
    for line in lines:
        k, v = _parse_env_line(line)
        if k is not None and v is not None:
            values[k] = v

    report: dict[str, str] = {}
    for key in SENSITIVE_ENV_KEYS:
        val = values.get(key, "")
        if not val:
            report[key] = "EMPTY"
        elif is_encrypted_secret(val):
            report[key] = "ENCRYPTED (enc:v1)"
        else:
            report[key] = "PLAINTEXT"
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Encrypt/decrypt sensitive keys in .env")
    parser.add_argument("action", choices=["status", "encrypt", "decrypt"])
    parser.add_argument("--env-file", type=Path, default=Path(".env"))
    args = parser.parse_args(argv)

    if not args.env_file.exists():
        print(f"Error: {args.env_file} not found.", file=sys.stderr)
        return 1

    if args.action == "status":
        for k, st in env_status(args.env_file).items():
            print(f"{k:28s}: {st}")
        return 0

    if args.action == "encrypt":
        count, generated = encrypt_env_file(args.env_file)
        if generated:
            print("Generated new 32-byte AES-256 ENCRYPTION_KEY in .env.")
        print(f"Encrypted {count} sensitive key(s) in {args.env_file}.")
        return 0

    count = decrypt_env_file(args.env_file)
    print(f"Decrypted {count} sensitive key(s) in {args.env_file}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
