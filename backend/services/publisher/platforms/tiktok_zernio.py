"""TikTok Mode 3 Publisher: Zernio 3rd-Party Social API (Direct Public Post + Caption, no TikTok Dev review)."""

import logging
from typing import Any

import httpx

from backend.services.publisher.base import (
    BasePublisher,
    PublishContext,
    PublishError,
    PublishResult,
)

logger = logging.getLogger(__name__)

ZERNIO_API_BASE = "https://api.zernio.com/v2"
ZERNIO_POSTS_URL = f"{ZERNIO_API_BASE}/posts"
ZERNIO_ACCOUNTS_URL = f"{ZERNIO_API_BASE}/accounts"

VALID_PRIVACY_LEVELS = {
    "PUBLIC_TO_EVERYONE",
    "MUTUAL_FOLLOW_FRIENDS",
    "FOLLOWER_OF_CREATOR",
    "SELF_ONLY",
}


def list_zernio_tiktok_accounts(api_key: str, timeout: float = 20.0) -> list[dict[str, Any]]:
    """Fetch connected TikTok accounts from Zernio API using the user's API key."""
    key = api_key.strip()
    if not key:
        raise PublishError("Zernio API key is required")

    with httpx.Client(timeout=timeout, follow_redirects=True) as client:
        resp = client.get(
            ZERNIO_ACCOUNTS_URL,
            headers={"Authorization": f"Bearer {key}"},
        )
        try:
            data = resp.json()
        except Exception as exc:
            raise PublishError(
                f"Zernio accounts non-JSON response HTTP {resp.status_code}: {resp.text[:300]}"
            ) from exc

    if resp.status_code >= 400:
        raise PublishError(f"Zernio accounts error HTTP {resp.status_code}: {data}")

    raw_items = data.get("accounts") or data.get("data") or (data if isinstance(data, list) else [])
    if not isinstance(raw_items, list):
        return []

    accounts: list[dict[str, Any]] = []
    for item in raw_items:
        if not isinstance(item, dict):
            continue
        platform = str(item.get("platform") or "").lower()
        if platform and platform != "tiktok":
            continue
        acc_id = str(item.get("_id") or item.get("id") or item.get("accountId") or "").strip()
        if not acc_id:
            continue
        accounts.append(
            {
                "id": acc_id,
                "username": str(
                    item.get("username")
                    or item.get("displayName")
                    or item.get("name")
                    or acc_id
                ),
                "platform": "tiktok",
            }
        )
    return accounts


class TikTokZernioPublisher(BasePublisher):
    """Publishes TikTok videos publicly with caption via Zernio v2 API.

    Required decrypted channel credentials JSON:
        {
            "api_key": "zn_xxxx",
            "account_id": "acc_xxxx",
            "privacy_level": "PUBLIC_TO_EVERYONE"  # optional
        }
    """

    mode = "tiktok_zernio"

    def __init__(self, timeout: float = 90.0) -> None:
        self.timeout = timeout

    def publish(self, ctx: PublishContext) -> PublishResult:
        if not isinstance(ctx.credentials, dict):
            raise PublishError("Zernio credentials must be a JSON object")

        api_key = str(ctx.credentials.get("api_key") or "").strip()
        account_id = str(ctx.credentials.get("account_id") or "").strip()
        privacy_level = str(ctx.credentials.get("privacy_level") or "PUBLIC_TO_EVERYONE").strip()
        if privacy_level not in VALID_PRIVACY_LEVELS:
            privacy_level = "PUBLIC_TO_EVERYONE"

        if not api_key or not account_id:
            raise PublishError("Zernio credentials require 'api_key' and 'account_id'")

        if not ctx.video_url or not ctx.video_url.startswith("http"):
            raise PublishError("Zernio TikTok publisher requires a public/presigned HTTPS video_url")

        payload: dict[str, Any] = {
            "content": ctx.caption[:2200],
            "mediaItems": [
                {
                    "type": "video",
                    "url": ctx.video_url,
                }
            ],
            "platforms": [
                {
                    "platform": "tiktok",
                    "accountId": account_id,
                    "platformOptions": {
                        "privacyLevel": privacy_level,
                        "allowComment": bool(ctx.credentials.get("allow_comment", True)),
                        "allowDuet": bool(ctx.credentials.get("allow_duet", True)),
                        "allowStitch": bool(ctx.credentials.get("allow_stitch", True)),
                        "contentPreviewConfirmed": True,
                        "expressConsentGiven": True,
                    },
                }
            ],
            "publishNow": True,
        }

        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Idempotency-Key": f"subpilot-{ctx.post_id}",
        }

        logger.info("[tiktok_zernio] Publishing post %s to TikTok account %s...", ctx.post_id, account_id)
        with httpx.Client(timeout=self.timeout, follow_redirects=True) as client:
            resp = client.post(ZERNIO_POSTS_URL, headers=headers, json=payload)

        try:
            data = resp.json()
        except Exception as exc:
            raise PublishError(
                f"Zernio API non-JSON response HTTP {resp.status_code}: {resp.text[:300]}"
            ) from exc

        if resp.status_code >= 400 or data.get("error"):
            raise PublishError(f"Zernio API error HTTP {resp.status_code}: {data}")

        post_obj = data.get("post") or data.get("data") or data
        platform_post_id = str(
            (post_obj.get("_id") if isinstance(post_obj, dict) else None)
            or (post_obj.get("id") if isinstance(post_obj, dict) else None)
            or data.get("id")
            or ""
        )

        return PublishResult(
            status="PUBLISHED",
            platform_post_id=platform_post_id or None,
            message=f"Published to TikTok via Zernio API (id={platform_post_id or 'ok'})",
        )
