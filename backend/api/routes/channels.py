"""Channel CRUD, encrypted credential management, cookie validation, and OAuth callback."""

from typing import Any, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from backend.core.crypto import CryptoError, decrypt_json, encrypt_json
from backend.core.database import Database, get_db

router = APIRouter(prefix="/channels", tags=["channels"])

PlatformType = Literal["tiktok", "facebook_reels"]
PublishMode = Literal["tiktok_api_draft", "tiktok_playwright", "facebook_reels_api"]
TargetLanguage = Literal["vi", "en"]


class ChannelCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    platform: PlatformType
    publish_mode: PublishMode
    target_language: TargetLanguage = "vi"
    credentials: dict[str, Any] | list[Any]
    proxy_url: Optional[str] = None
    style_preset: dict[str, Any] = Field(default_factory=dict)
    is_active: bool = True


class ChannelUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    publish_mode: Optional[PublishMode] = None
    target_language: Optional[TargetLanguage] = None
    credentials: Optional[dict[str, Any] | list[Any]] = None
    proxy_url: Optional[str] = None
    style_preset: Optional[dict[str, Any]] = None
    is_active: Optional[bool] = None


def _sanitize_channel(row: dict[str, Any]) -> dict[str, Any]:
    """Never expose raw or encrypted credentials in API responses."""
    safe = {k: v for k, v in row.items() if k != "credentials_encrypted"}
    safe["has_credentials"] = bool(row.get("credentials_encrypted"))
    return safe


@router.get("")
def list_channels(
    active_only: bool = Query(default=False),
    db: Database = Depends(get_db),
) -> list[dict[str, Any]]:
    return [_sanitize_channel(row) for row in db.list_channels(active_only=active_only)]


@router.post("", status_code=201)
def create_channel(
    payload: ChannelCreateRequest,
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    try:
        encrypted = encrypt_json(payload.credentials)
    except CryptoError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    created = db.create_channel(
        {
            "name": payload.name,
            "platform": payload.platform,
            "publish_mode": payload.publish_mode,
            "target_language": payload.target_language,
            "credentials_encrypted": encrypted,
            "proxy_url": payload.proxy_url,
            "style_preset": payload.style_preset,
            "is_active": payload.is_active,
        }
    )
    return _sanitize_channel(created)


@router.patch("/{channel_id}")
def update_channel(
    channel_id: str,
    payload: ChannelUpdateRequest,
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    updates = payload.model_dump(exclude_none=True, exclude={"credentials"})
    if payload.credentials is not None:
        try:
            updates["credentials_encrypted"] = encrypt_json(payload.credentials)
        except CryptoError as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc

    if not updates:
        raise HTTPException(status_code=400, detail="No fields provided for update")

    updated = db.update_channel(channel_id, updates)
    if not updated:
        raise HTTPException(status_code=404, detail="Channel not found")
    return _sanitize_channel(updated)


@router.delete("/{channel_id}", status_code=204)
def delete_channel(channel_id: str, db: Database = Depends(get_db)) -> None:
    if not db.delete_channel(channel_id):
        raise HTTPException(status_code=404, detail="Channel not found")


@router.post("/{channel_id}/test-cookies")
def test_channel_cookies(channel_id: str, db: Database = Depends(get_db)) -> dict[str, Any]:
    """Verify stored credentials decrypt cleanly and contain required TikTok session cookies."""
    channel = db.get_channel(channel_id)
    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found")

    try:
        creds = decrypt_json(channel["credentials_encrypted"])
    except CryptoError as exc:
        raise HTTPException(status_code=400, detail=f"Credential decrypt failed: {exc}") from exc

    cookies = creds if isinstance(creds, list) else creds.get("cookies", [])
    if not isinstance(cookies, list) or not cookies:
        return {"valid": False, "cookie_count": 0, "reason": "No cookie list found in credentials"}

    names = {str(c.get("name", "")) for c in cookies if isinstance(c, dict)}
    has_session = bool(names & {"sessionid", "sessionid_ss", "sid_tt"})
    return {
        "valid": has_session,
        "cookie_count": len(cookies),
        "has_session_cookie": has_session,
        "reason": "OK" if has_session else "Missing TikTok sessionid/sid_tt cookie",
    }


@router.get("/oauth/tiktok/callback")
def tiktok_oauth_callback(
    code: str = Query(...),
    state: Optional[str] = Query(default=None),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    """Exchange TikTok OAuth 2.0 code for tokens; encrypt & save if state=channel_id."""
    from backend.services.publisher.base import PublishError
    from backend.services.publisher.platforms.tiktok_api import exchange_oauth_code

    try:
        tokens = exchange_oauth_code(code)
    except PublishError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if state:
        try:
            encrypted = encrypt_json(tokens)
            updated = db.update_channel(state, {"credentials_encrypted": encrypted})
            if updated:
                return {"status": "connected", "channel_id": state, "open_id": tokens.get("open_id")}
        except CryptoError as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc

    return {
        "status": "exchanged",
        "open_id": tokens.get("open_id"),
        "scope": tokens.get("scope"),
        "expires_at": tokens.get("expires_at"),
    }
