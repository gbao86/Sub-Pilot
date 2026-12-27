"""Channel CRUD, encrypted credential management, cookie validation, and OAuth callback."""

from typing import Any, Literal, Optional
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import HTMLResponse, RedirectResponse
from pydantic import BaseModel, Field

from backend.core.auth import get_current_user
from backend.core.config import get_settings
from backend.core.crypto import CryptoError, decrypt_json, encrypt_json
from backend.core.database import Database, get_db

router = APIRouter(prefix="/channels", tags=["channels"])

PlatformType = Literal["tiktok", "facebook_reels"]
PublishMode = Literal["tiktok_api_draft", "tiktok_playwright", "tiktok_zernio", "facebook_reels_api"]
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


def _get_owned_channel(channel_id: str, user_id: str, db: Database) -> dict[str, Any]:
    channel = db.get_channel(channel_id)
    if not channel or channel.get("user_id") != user_id:
        raise HTTPException(status_code=404, detail="Channel not found")
    return channel


@router.get("")
def list_channels(
    active_only: bool = Query(default=False),
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> list[dict[str, Any]]:
    return [
        _sanitize_channel(row)
        for row in db.list_channels(active_only=active_only, user_id=current_user["id"])
    ]


@router.post("", status_code=201)
def create_channel(
    payload: ChannelCreateRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    try:
        encrypted = encrypt_json(payload.credentials)
    except CryptoError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    created = db.create_channel(
        {
            "user_id": current_user["id"],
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
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    _get_owned_channel(channel_id, current_user["id"], db)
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
def delete_channel(
    channel_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> None:
    _get_owned_channel(channel_id, current_user["id"], db)
    db.delete_channel(channel_id)


@router.post("/{channel_id}/test-cookies")
def test_channel_cookies(
    channel_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    """Verify stored credentials decrypt cleanly and contain required TikTok session cookies."""
    channel = _get_owned_channel(channel_id, current_user["id"], db)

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


class ZernioAccountsRequest(BaseModel):
    api_key: str = Field(..., min_length=1)


@router.post("/zernio/accounts")
def fetch_zernio_tiktok_accounts(
    payload: ZernioAccountsRequest,
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Fetch connected TikTok accounts from Zernio API so the UI can pick an accountId."""
    from backend.services.publisher.base import PublishError
    from backend.services.publisher.platforms.tiktok_zernio import list_zernio_tiktok_accounts

    try:
        accounts = list_zernio_tiktok_accounts(payload.api_key)
    except PublishError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"accounts": accounts}


@router.get("/oauth/tiktok/start")
def tiktok_oauth_start(
    channel_name: str = Query(default="TikTok Channel"),
    target_language: TargetLanguage = Query(default="vi"),
    return_url: Optional[str] = Query(default=None),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    """Generate the TikTok OAuth 2.0 authorization URL for 1-click channel connection."""
    settings = get_settings()
    if not settings.tiktok_client_key or not settings.tiktok_redirect_uri:
        raise HTTPException(
            status_code=400,
            detail="TIKTOK_CLIENT_KEY and TIKTOK_REDIRECT_URI are not configured on backend.",
        )

    import base64
    import json

    state_payload = json.dumps(
        {
            "user_id": current_user["id"],
            "name": channel_name.strip() or "TikTok Channel",
            "lang": target_language,
            "return_url": return_url or "",
        },
        ensure_ascii=False,
    )
    state_token = base64.urlsafe_b64encode(state_payload.encode("utf-8")).decode("ascii")

    params = urlencode(
        {
            "client_key": settings.tiktok_client_key,
            "scope": "user.info.basic,video.upload,video.publish",
            "response_type": "code",
            "redirect_uri": settings.tiktok_redirect_uri,
            "state": state_token,
        }
    )
    return {"auth_url": f"https://www.tiktok.com/v2/auth/authorize/?{params}"}


@router.get("/oauth/tiktok/callback", response_model=None)
def tiktok_oauth_callback(
    code: str = Query(...),
    state: Optional[str] = Query(default=None),
    db: Database = Depends(get_db),
):
    """Exchange TikTok OAuth 2.0 code for tokens, create/update channel, and redirect back to UI."""
    import base64
    import json

    from backend.services.publisher.base import PublishError
    from backend.services.publisher.platforms.tiktok_api import exchange_oauth_code

    try:
        tokens = exchange_oauth_code(code)
    except PublishError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    channel_name = "TikTok Channel"
    target_lang: TargetLanguage = "vi"
    return_url = ""
    state_user_id: Optional[str] = None
    existing_channel_id: Optional[str] = None

    if state:
        try:
            padded = state + "=" * (-len(state) % 4)
            parsed_state = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
            if isinstance(parsed_state, dict):
                channel_name = str(parsed_state.get("name") or channel_name)
                if parsed_state.get("lang") in ("vi", "en"):
                    target_lang = parsed_state["lang"]
                return_url = str(parsed_state.get("return_url") or "")
                if parsed_state.get("user_id"):
                    state_user_id = str(parsed_state["user_id"])
        except Exception:
            existing_channel_id = state

    try:
        encrypted = encrypt_json(tokens)
    except CryptoError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    if existing_channel_id:
        db.update_channel(existing_channel_id, {"credentials_encrypted": encrypted})
    else:
        channel_row: dict[str, Any] = {
            "name": channel_name,
            "platform": "tiktok",
            "publish_mode": "tiktok_api_draft",
            "target_language": target_lang,
            "credentials_encrypted": encrypted,
            "is_active": True,
        }
        if state_user_id:
            channel_row["user_id"] = state_user_id
        db.create_channel(channel_row)

    if return_url and return_url.startswith("http"):
        sep = "&" if "?" in return_url else "?"
        return RedirectResponse(url=f"{return_url}{sep}tiktok_connected=1")

    return HTMLResponse(
        "<html><body style='font-family:sans-serif;padding:40px;text-align:center'>"
        "<h2>✅ Kết nối TikTok thành công!</h2>"
        "<p>Bạn có thể đóng tab này và quay lại Sub-Pilot.</p>"
        "</body></html>"
    )
