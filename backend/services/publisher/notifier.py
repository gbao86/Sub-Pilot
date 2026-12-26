"""Telegram Bot API notifier for publish results, TikTok 1-tap captions, and error screenshots."""

import html
import logging
from pathlib import Path
from typing import Optional

import httpx

from backend.core.config import get_settings

logger = logging.getLogger(__name__)


class TelegramNotifier:
    """Sends concise status alerts & error screenshots via Telegram Bot API."""

    def __init__(
        self,
        bot_token: Optional[str] = None,
        chat_id: Optional[str] = None,
        timeout: float = 15.0,
    ) -> None:
        settings = get_settings()
        self.bot_token = bot_token or settings.telegram_bot_token
        self.chat_id = chat_id or settings.telegram_chat_id
        self.timeout = timeout

    @property
    def is_configured(self) -> bool:
        return bool(self.bot_token and self.chat_id)

    def _api_url(self, method: str) -> str:
        return f"https://api.telegram.org/bot{self.bot_token}/{method}"

    def send_message(self, text: str, parse_mode: str = "HTML") -> bool:
        """Send a text message to the configured Telegram chat."""
        if not self.is_configured:
            logger.debug("Telegram notifier not configured; skipping alert.")
            return False

        try:
            with httpx.Client(timeout=self.timeout) as client:
                resp = client.post(
                    self._api_url("sendMessage"),
                    json={
                        "chat_id": self.chat_id,
                        "text": text[:4096],
                        "parse_mode": parse_mode,
                        "disable_web_page_preview": True,
                    },
                )
                resp.raise_for_status()
            return True
        except Exception as exc:
            logger.warning("Failed to send Telegram message: %s", exc)
            return False

    def send_photo(self, photo: str | Path, caption: str, parse_mode: str = "HTML") -> bool:
        """Send a screenshot photo (local path or URL) with caption to Telegram."""
        if not self.is_configured:
            logger.debug("Telegram notifier not configured; skipping photo alert.")
            return False

        try:
            with httpx.Client(timeout=self.timeout) as client:
                if isinstance(photo, Path) and photo.exists():
                    with photo.open("rb") as fp:
                        resp = client.post(
                            self._api_url("sendPhoto"),
                            data={
                                "chat_id": self.chat_id,
                                "caption": caption[:1024],
                                "parse_mode": parse_mode,
                            },
                            files={"photo": (photo.name, fp, "image/png")},
                        )
                else:
                    resp = client.post(
                        self._api_url("sendPhoto"),
                        json={
                            "chat_id": self.chat_id,
                            "photo": str(photo),
                            "caption": caption[:1024],
                            "parse_mode": parse_mode,
                        },
                    )
                resp.raise_for_status()
            return True
        except Exception as exc:
            logger.warning("Failed to send Telegram photo: %s", exc)
            return False

    def notify_published(
        self,
        channel_name: str,
        publish_mode: str,
        caption: str,
        platform_post_id: Optional[str] = None,
    ) -> bool:
        safe_ch = html.escape(channel_name)
        safe_cap = html.escape(caption[:250])
        id_line = f"\n<b>Post ID:</b> <code>{html.escape(platform_post_id)}</code>" if platform_post_id else ""
        msg = (
            f"✅ <b>PUBLISHED</b> — {safe_ch}\n"
            f"<b>Mode:</b> <code>{html.escape(publish_mode)}</code>{id_line}\n"
            f"<b>Caption:</b> {safe_cap}"
        )
        return self.send_message(msg)

    def notify_drafted_tiktok(self, channel_name: str, caption: str) -> bool:
        """Send 1-tap copyable caption when TikTok API Draft lands in phone Inbox."""
        safe_ch = html.escape(channel_name)
        safe_cap = html.escape(caption)
        msg = (
            f"📥 <b>TIKTOK DRAFT READY</b> — {safe_ch}\n"
            f"Video đã lên mục Nháp (Inbox) trên TikTok. Chạm vào caption bên dưới để copy 1 chạm:\n\n"
            f"<code>{safe_cap}</code>"
        )
        return self.send_message(msg)

    def notify_failed(
        self,
        channel_name: str,
        publish_mode: str,
        error_message: str,
        retry_count: int,
        will_retry: bool = False,
        screenshot_path: Optional[Path] = None,
        screenshot_url: Optional[str] = None,
    ) -> bool:
        safe_ch = html.escape(channel_name)
        safe_err = html.escape(error_message[:500])
        retry_note = (
            f"Sẽ thử lại sau 10 phút (lần {retry_count}/2)."
            if will_retry
            else f"Đã dừng sau {retry_count} lần thử."
        )
        msg = (
            f"❌ <b>PUBLISH FAILED</b> — {safe_ch}\n"
            f"<b>Mode:</b> <code>{html.escape(publish_mode)}</code>\n"
            f"<b>Status:</b> {retry_note}\n"
            f"<b>Error:</b> <code>{safe_err}</code>"
        )
        if screenshot_path and screenshot_path.exists():
            return self.send_photo(screenshot_path, msg)
        if screenshot_url:
            return self.send_photo(screenshot_url, msg)
        return self.send_message(msg)
