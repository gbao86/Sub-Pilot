"""TikTok Mode 1 Publisher: Official Content Posting API (Inbox/Drafts, zero ban risk)."""

import logging
import time
from typing import Any, Optional

import httpx

from backend.core.config import get_settings
from backend.services.publisher.base import (
    BasePublisher,
    PublishContext,
    PublishError,
    PublishResult,
)

logger = logging.getLogger(__name__)

TIKTOK_TOKEN_URL = "https://open.tiktokapis.com/v2/oauth/token/"
TIKTOK_INBOX_INIT_URL = "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/"


def exchange_oauth_code(
    code: str,
    client_key: Optional[str] = None,
    client_secret: Optional[str] = None,
    redirect_uri: Optional[str] = None,
    timeout: float = 25.0,
) -> dict[str, Any]:
    """Exchange a TikTok OAuth 2.0 authorization code for access + refresh tokens."""
    settings = get_settings()
    ck = (client_key or settings.tiktok_client_key or "").strip()
    cs = (client_secret or settings.tiktok_client_secret or "").strip()
    ru = (redirect_uri or settings.tiktok_redirect_uri or "").strip()
    if not all([ck, cs, ru]):
        raise PublishError("TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET, TIKTOK_REDIRECT_URI must be configured")

    with httpx.Client(timeout=timeout) as client:
        resp = client.post(
            TIKTOK_TOKEN_URL,
            data={
                "client_key": ck,
                "client_secret": cs,
                "code": code,
                "grant_type": "authorization_code",
                "redirect_uri": ru,
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        data = resp.json()

    if resp.status_code >= 400 or data.get("error"):
        raise PublishError(f"TikTok OAuth code exchange failed: {data}")

    expires_in = int(data.get("expires_in") or 86400)
    data["expires_at"] = int(time.time()) + expires_in - 120
    return data


def refresh_oauth_token(
    refresh_token: str,
    client_key: Optional[str] = None,
    client_secret: Optional[str] = None,
    timeout: float = 25.0,
) -> dict[str, Any]:
    """Refresh an expired TikTok OAuth access_token using refresh_token."""
    settings = get_settings()
    ck = (client_key or settings.tiktok_client_key or "").strip()
    cs = (client_secret or settings.tiktok_client_secret or "").strip()
    if not all([ck, cs]):
        raise PublishError("TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET must be configured for token refresh")

    with httpx.Client(timeout=timeout) as client:
        resp = client.post(
            TIKTOK_TOKEN_URL,
            data={
                "client_key": ck,
                "client_secret": cs,
                "grant_type": "refresh_token",
                "refresh_token": refresh_token,
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        data = resp.json()

    if resp.status_code >= 400 or data.get("error"):
        raise PublishError(f"TikTok OAuth token refresh failed: {data}")

    expires_in = int(data.get("expires_in") or 86400)
    data["expires_at"] = int(time.time()) + expires_in - 120
    return data


class TikTokApiDraftPublisher(BasePublisher):
    """Uploads video to TikTok Creator Inbox/Drafts via Official Content Posting API.

    Required decrypted channel credentials JSON:
        {
            "access_token": "act.xxxx",
            "refresh_token": "rft.xxxx",
            "expires_at": 1799999999  # optional epoch seconds
        }
    """

    mode = "tiktok_api_draft"

    def __init__(self, timeout: float = 90.0) -> None:
        self.timeout = timeout

    def publish(self, ctx: PublishContext) -> PublishResult:
        if not isinstance(ctx.credentials, dict):
            raise PublishError("TikTok API credentials must be a JSON object")

        creds = dict(ctx.credentials)
        access_token = str(creds.get("access_token") or "").strip()
        refresh_token = str(creds.get("refresh_token") or "").strip()
        expires_at = int(creds.get("expires_at") or 0)
        updated_creds: Optional[dict[str, Any]] = None

        # Auto-refresh OAuth access token when expired or missing
        if (not access_token or (expires_at > 0 and time.time() >= expires_at)) and refresh_token:
            logger.info("[tiktok_api] Refreshing expired TikTok OAuth access_token...")
            refreshed = refresh_oauth_token(refresh_token)
            creds.update(refreshed)
            access_token = str(creds.get("access_token") or "").strip()
            updated_creds = creds

        if not access_token:
            raise PublishError("TikTok API credentials missing valid 'access_token'")

        headers = {
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json; charset=UTF-8",
        }

        with httpx.Client(timeout=self.timeout, follow_redirects=True) as client:
            if ctx.local_video_path and ctx.local_video_path.exists():
                publish_id = self._upload_via_file_upload(client, headers, ctx)
            elif ctx.video_url and ctx.video_url.startswith("http"):
                publish_id = self._upload_via_pull_url(client, headers, ctx)
            else:
                raise PublishError("TikTok API draft requires either local_video_path or presigned video_url")

        return PublishResult(
            status="DRAFTED",
            platform_post_id=publish_id,
            message=f"Uploaded video to TikTok Inbox Drafts (publish_id={publish_id})",
            updated_credentials=updated_creds,
        )

    def _upload_via_pull_url(
        self, client: httpx.Client, headers: dict[str, str], ctx: PublishContext
    ) -> str:
        logger.info("[tiktok_api] Initializing inbox PULL_FROM_URL upload...")
        resp = client.post(
            TIKTOK_INBOX_INIT_URL,
            headers=headers,
            json={
                "source_info": {
                    "source": "PULL_FROM_URL",
                    "video_url": ctx.video_url,
                }
            },
        )
        data = self._parse_tiktok_response(resp)
        publish_id = str((data.get("data") or {}).get("publish_id") or "")
        if not publish_id:
            raise PublishError(f"TikTok inbox init missing publish_id: {data}")
        return publish_id

    def _upload_via_file_upload(
        self, client: httpx.Client, headers: dict[str, str], ctx: PublishContext
    ) -> str:
        assert ctx.local_video_path is not None
        file_bytes = ctx.local_video_path.read_bytes()
        video_size = len(file_bytes)
        if video_size == 0:
            raise PublishError("Cannot upload empty video file to TikTok Inbox")

        logger.info("[tiktok_api] Initializing inbox FILE_UPLOAD (%d bytes)...", video_size)
        init_resp = client.post(
            TIKTOK_INBOX_INIT_URL,
            headers=headers,
            json={
                "source_info": {
                    "source": "FILE_UPLOAD",
                    "video_size": video_size,
                    "chunk_size": video_size,
                    "total_chunk_count": 1,
                }
            },
        )
        init_data = self._parse_tiktok_response(init_resp)
        payload = init_data.get("data") or {}
        publish_id = str(payload.get("publish_id") or "")
        upload_url = str(payload.get("upload_url") or "")
        if not publish_id or not upload_url:
            raise PublishError(f"TikTok FILE_UPLOAD init missing publish_id/upload_url: {init_data}")

        put_resp = client.put(
            upload_url,
            content=file_bytes,
            headers={
                "Content-Type": "video/mp4",
                "Content-Length": str(video_size),
                "Content-Range": f"bytes 0-{video_size - 1}/{video_size}",
            },
        )
        if put_resp.status_code not in (200, 201, 206):
            raise PublishError(
                f"TikTok FILE_UPLOAD PUT failed HTTP {put_resp.status_code}: {put_resp.text[:300]}"
            )
        return publish_id

    @staticmethod
    def _parse_tiktok_response(resp: httpx.Response) -> dict[str, Any]:
        try:
            data = resp.json()
        except Exception as exc:
            raise PublishError(
                f"TikTok API non-JSON response HTTP {resp.status_code}: {resp.text[:300]}"
            ) from exc

        err = data.get("error") or {}
        err_code = str(err.get("code") or "ok").lower()
        if resp.status_code >= 400 or (err_code and err_code != "ok"):
            raise PublishError(f"TikTok API error HTTP {resp.status_code}: {data}")
        return data
