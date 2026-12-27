"""TikTok Mode 1 Publisher: Official Content Posting API (Direct Post + Caption with Inbox Draft fallback)."""

import logging
import math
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
TIKTOK_CREATOR_INFO_URL = "https://open.tiktokapis.com/v2/post/publish/creator_info/query/"
TIKTOK_DIRECT_INIT_URL = "https://open.tiktokapis.com/v2/post/publish/video/init/"
TIKTOK_INBOX_INIT_URL = "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/"

# TikTok FILE_UPLOAD chunking rules:
# - Single chunk allowed up to 64 MB
# - Multi-chunk: each chunk 5 MB..64 MB (last chunk can be up to 128 MB)
MAX_SINGLE_CHUNK_BYTES = 64 * 1024 * 1024
DEFAULT_MULTI_CHUNK_BYTES = 10 * 1024 * 1024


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
    """Publishes videos via Official TikTok Content Posting API.

    Behavior:
      1. By default (`direct_post=True`), attempts Direct Post (`/v2/post/publish/video/init/`)
         which attaches the caption (`post_info.title`) and auto-publishes (`status="PUBLISHED"`).
      2. If TikTok returns `unaudited_client_can_only_post_to_private_accounts` (Sandbox / unaudited),
         automatically retries Direct Post with `privacy_level="SELF_ONLY"` so caption + video still post.
      3. If the token lacks `video.publish` scope (or `direct_post=False`), falls back to
         Creator Inbox/Drafts (`/v2/post/publish/inbox/video/init/`, `status="DRAFTED"`).

    Required decrypted channel credentials JSON:
        {
            "access_token": "act.xxxx",
            "refresh_token": "rft.xxxx",
            "expires_at": 1799999999,          # optional epoch seconds
            "privacy_level": "PUBLIC_TO_EVERYONE",  # optional
            "direct_post": true                # optional (default: true)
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

        want_direct = creds.get("direct_post", True) is not False
        preferred_privacy = str(creds.get("privacy_level") or "PUBLIC_TO_EVERYONE").strip()

        with httpx.Client(timeout=self.timeout, follow_redirects=True) as client:
            if want_direct:
                direct_result = self._try_direct_post(
                    client=client,
                    headers=headers,
                    ctx=ctx,
                    creds=creds,
                    preferred_privacy=preferred_privacy,
                    updated_creds=updated_creds,
                )
                if direct_result is not None:
                    return direct_result

            # Fallback (or explicit Draft mode): Inbox/Drafts
            publish_id = self._execute_upload(
                client=client,
                headers=headers,
                init_url=TIKTOK_INBOX_INIT_URL,
                ctx=ctx,
                post_info=None,
            )

        return PublishResult(
            status="DRAFTED",
            platform_post_id=publish_id,
            message=f"Uploaded video to TikTok Inbox Drafts (publish_id={publish_id})",
            updated_credentials=updated_creds,
        )

    def _try_direct_post(
        self,
        client: httpx.Client,
        headers: dict[str, str],
        ctx: PublishContext,
        creds: dict[str, Any],
        preferred_privacy: str,
        updated_creds: Optional[dict[str, Any]],
    ) -> Optional[PublishResult]:
        """Attempt Direct Post with caption. Returns None to signal Inbox Draft fallback."""
        privacy = self._resolve_privacy_level(client, headers, preferred_privacy)
        post_info = self._build_post_info(ctx.caption, privacy, creds)

        try:
            publish_id = self._execute_upload(
                client=client,
                headers=headers,
                init_url=TIKTOK_DIRECT_INIT_URL,
                ctx=ctx,
                post_info=post_info,
            )
            return PublishResult(
                status="PUBLISHED",
                platform_post_id=publish_id,
                message=f"Direct posted video with caption to TikTok ({privacy}, publish_id={publish_id})",
                updated_credentials=updated_creds,
            )
        except PublishError as exc:
            err_lower = str(exc).lower()
            # Unaudited/Sandbox apps must post as SELF_ONLY -> retry Direct Post with SELF_ONLY
            if (
                privacy != "SELF_ONLY"
                and (
                    "unaudited_client_can_only_post_to_private_accounts" in err_lower
                    or "privacy_level" in err_lower
                )
            ):
                logger.warning(
                    "[tiktok_api] Direct post rejected privacy=%s (unaudited/sandbox); retrying with SELF_ONLY...",
                    privacy,
                )
                retry_info = self._build_post_info(ctx.caption, "SELF_ONLY", creds)
                publish_id = self._execute_upload(
                    client=client,
                    headers=headers,
                    init_url=TIKTOK_DIRECT_INIT_URL,
                    ctx=ctx,
                    post_info=retry_info,
                )
                return PublishResult(
                    status="PUBLISHED",
                    platform_post_id=publish_id,
                    message=f"Direct posted video with caption to TikTok (SELF_ONLY sandbox, publish_id={publish_id})",
                    updated_credentials=updated_creds,
                )

            # Missing video.publish scope -> gracefully fall back to Inbox Drafts
            if any(
                marker in err_lower
                for marker in ("scope_not_authorized", "insufficient_scope", "video.publish")
            ):
                logger.warning(
                    "[tiktok_api] Token lacks video.publish scope; falling back to Inbox Drafts."
                )
                return None

            raise

    @staticmethod
    def _build_post_info(caption: str, privacy_level: str, creds: dict[str, Any]) -> dict[str, Any]:
        return {
            "title": (caption or "")[:2200],
            "privacy_level": privacy_level,
            "disable_duet": bool(creds.get("disable_duet", False)),
            "disable_comment": bool(creds.get("disable_comment", False)),
            "disable_stitch": bool(creds.get("disable_stitch", False)),
        }

    def _resolve_privacy_level(
        self, client: httpx.Client, headers: dict[str, str], preferred: str
    ) -> str:
        """Query creator_info to ensure chosen privacy_level is permitted for this creator."""
        try:
            resp = client.post(TIKTOK_CREATOR_INFO_URL, headers=headers, json={})
            if resp.status_code == 200:
                data = resp.json()
                options = (data.get("data") or {}).get("privacy_level_options") or []
                if isinstance(options, list) and options:
                    if preferred in options:
                        return preferred
                    if "PUBLIC_TO_EVERYONE" in options:
                        return "PUBLIC_TO_EVERYONE"
                    return str(options[0])
        except Exception as exc:
            logger.debug("[tiktok_api] creator_info/query skipped: %s", exc)
        return preferred

    def _execute_upload(
        self,
        client: httpx.Client,
        headers: dict[str, str],
        init_url: str,
        ctx: PublishContext,
        post_info: Optional[dict[str, Any]],
    ) -> str:
        if ctx.local_video_path and ctx.local_video_path.exists():
            return self._upload_via_file_upload(client, headers, init_url, ctx, post_info)
        if ctx.video_url and ctx.video_url.startswith("http"):
            return self._upload_via_pull_url(client, headers, init_url, ctx, post_info)
        raise PublishError("TikTok API requires either local_video_path or presigned video_url")

    def _upload_via_pull_url(
        self,
        client: httpx.Client,
        headers: dict[str, str],
        init_url: str,
        ctx: PublishContext,
        post_info: Optional[dict[str, Any]],
    ) -> str:
        logger.info("[tiktok_api] Initializing PULL_FROM_URL upload (%s)...", init_url)
        body: dict[str, Any] = {
            "source_info": {
                "source": "PULL_FROM_URL",
                "video_url": ctx.video_url,
            }
        }
        if post_info is not None:
            body["post_info"] = post_info

        resp = client.post(init_url, headers=headers, json=body)
        data = self._parse_tiktok_response(resp)
        publish_id = str((data.get("data") or {}).get("publish_id") or "")
        if not publish_id:
            raise PublishError(f"TikTok init missing publish_id: {data}")
        return publish_id

    def _upload_via_file_upload(
        self,
        client: httpx.Client,
        headers: dict[str, str],
        init_url: str,
        ctx: PublishContext,
        post_info: Optional[dict[str, Any]],
    ) -> str:
        assert ctx.local_video_path is not None
        file_bytes = ctx.local_video_path.read_bytes()
        video_size = len(file_bytes)
        if video_size == 0:
            raise PublishError("Cannot upload empty video file to TikTok")

        if video_size <= MAX_SINGLE_CHUNK_BYTES:
            chunk_size = video_size
            total_chunks = 1
        else:
            chunk_size = DEFAULT_MULTI_CHUNK_BYTES
            total_chunks = max(1, math.floor(video_size / chunk_size))

        logger.info(
            "[tiktok_api] Initializing FILE_UPLOAD (%d bytes, %d chunk(s)) to %s...",
            video_size,
            total_chunks,
            init_url,
        )
        body: dict[str, Any] = {
            "source_info": {
                "source": "FILE_UPLOAD",
                "video_size": video_size,
                "chunk_size": chunk_size,
                "total_chunk_count": total_chunks,
            }
        }
        if post_info is not None:
            body["post_info"] = post_info

        init_resp = client.post(init_url, headers=headers, json=body)
        init_data = self._parse_tiktok_response(init_resp)
        payload = init_data.get("data") or {}
        publish_id = str(payload.get("publish_id") or "")
        upload_url = str(payload.get("upload_url") or "")
        if not publish_id or not upload_url:
            raise PublishError(f"TikTok FILE_UPLOAD init missing publish_id/upload_url: {init_data}")

        for idx in range(total_chunks):
            start = idx * chunk_size
            # Final chunk absorbs any trailing remainder bytes (TikTok spec allows up to 128MB on final chunk)
            end = video_size if idx == total_chunks - 1 else start + chunk_size
            chunk = file_bytes[start:end]
            put_resp = client.put(
                upload_url,
                content=chunk,
                headers={
                    "Content-Type": "video/mp4",
                    "Content-Length": str(len(chunk)),
                    "Content-Range": f"bytes {start}-{end - 1}/{video_size}",
                },
            )
            if put_resp.status_code not in (200, 201, 206):
                raise PublishError(
                    f"TikTok FILE_UPLOAD chunk {idx + 1}/{total_chunks} failed HTTP {put_resp.status_code}: {put_resp.text[:300]}"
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
