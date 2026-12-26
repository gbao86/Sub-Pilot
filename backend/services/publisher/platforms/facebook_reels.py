"""Facebook Reels Publisher via Meta Graph API 3-step flow (start -> upload -> finish)."""

import logging
from typing import Any, Optional

import httpx

from backend.services.publisher.base import (
    BasePublisher,
    PublishContext,
    PublishError,
    PublishResult,
)

logger = logging.getLogger(__name__)

DEFAULT_GRAPH_VERSION = "v21.0"


class FacebookReelsPublisher(BasePublisher):
    """Publishes vertical MP4 videos to a Facebook Page as Reels via Meta Graph API.

    Required decrypted channel credentials JSON:
        {
            "page_id": "1234567890",
            "page_access_token": "EAAG...",
            "graph_api_version": "v21.0"  # optional
        }
    """

    mode = "facebook_reels_api"

    def __init__(self, timeout: float = 90.0) -> None:
        self.timeout = timeout

    def publish(self, ctx: PublishContext) -> PublishResult:
        if not isinstance(ctx.credentials, dict):
            raise PublishError("Facebook Reels credentials must be a JSON object")

        page_id = str(ctx.credentials.get("page_id") or "").strip()
        access_token = str(
            ctx.credentials.get("page_access_token") or ctx.credentials.get("access_token") or ""
        ).strip()
        graph_version = str(ctx.credentials.get("graph_api_version") or DEFAULT_GRAPH_VERSION).strip()

        if not page_id or not access_token:
            raise PublishError("Facebook Reels credentials missing 'page_id' or 'page_access_token'")
        if not ctx.video_url or not ctx.video_url.startswith("http"):
            raise PublishError("Facebook Reels publisher requires a valid presigned video_url")

        reels_endpoint = f"https://graph.facebook.com/{graph_version}/{page_id}/video_reels"

        with httpx.Client(timeout=self.timeout, follow_redirects=True) as client:
            # Step 1: Initialize upload session (upload_phase=start)
            logger.info("[facebook_reels] Step 1/3 start upload for page %s", page_id)
            start_resp = client.post(
                reels_endpoint,
                data={
                    "upload_phase": "start",
                    "access_token": access_token,
                },
            )
            start_data = self._parse_graph_response(start_resp, "start")
            video_id = str(start_data.get("video_id") or "")
            upload_url = str(start_data.get("upload_url") or "")
            if not video_id or not upload_url:
                raise PublishError(f"Facebook start phase missing video_id/upload_url: {start_data}")

            # Step 2: Hosted URL transfer via file_url header
            logger.info("[facebook_reels] Step 2/3 upload video_id=%s via presigned URL", video_id)
            upload_resp = client.post(
                upload_url,
                headers={
                    "Authorization": f"OAuth {access_token}",
                    "file_url": ctx.video_url,
                },
            )
            upload_data = self._parse_graph_response(upload_resp, "upload")
            if upload_data.get("success") is False:
                raise PublishError(f"Facebook upload phase returned success=false: {upload_data}")

            # Step 3: Publish Reel (upload_phase=finish, video_state=PUBLISHED)
            logger.info("[facebook_reels] Step 3/3 finish & publish video_id=%s", video_id)
            finish_resp = client.post(
                reels_endpoint,
                data={
                    "upload_phase": "finish",
                    "video_id": video_id,
                    "video_state": "PUBLISHED",
                    "description": ctx.caption,
                    "access_token": access_token,
                },
            )
            finish_data = self._parse_graph_response(finish_resp, "finish")
            if finish_data.get("success") is False:
                raise PublishError(f"Facebook finish phase failed: {finish_data}")

        return PublishResult(
            status="PUBLISHED",
            platform_post_id=video_id,
            message=f"Published Facebook Reel {video_id}",
            extra={"page_id": page_id},
        )

    @staticmethod
    def _parse_graph_response(resp: httpx.Response, phase: str) -> dict[str, Any]:
        try:
            data = resp.json()
        except Exception as exc:
            raise PublishError(
                f"Facebook Graph API ({phase}) non-JSON response HTTP {resp.status_code}: {resp.text[:300]}"
            ) from exc

        if resp.status_code >= 400 or "error" in data:
            err = data.get("error") or data
            raise PublishError(f"Facebook Graph API ({phase}) error HTTP {resp.status_code}: {err}")
        return data
