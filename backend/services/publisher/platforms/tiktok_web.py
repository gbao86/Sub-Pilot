"""TikTok Mode 2 Publisher: Playwright + TikTok Studio Web (Cookies + Proxy + Error Screenshots)."""

import logging
from pathlib import Path
from typing import Any, Optional
from urllib.parse import urlparse

from backend.services.publisher.base import (
    BasePublisher,
    PublishContext,
    PublishError,
    PublishResult,
)

logger = logging.getLogger(__name__)

TIKTOK_STUDIO_UPLOAD_URL = "https://www.tiktok.com/tiktokstudio/upload"
DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)


def parse_proxy_config(proxy_url: Optional[str]) -> Optional[dict[str, str]]:
    """Convert 'http://user:pass@host:port' into Playwright proxy dict."""
    if not proxy_url or not proxy_url.strip():
        return None
    parsed = urlparse(proxy_url.strip())
    if not parsed.hostname:
        return None
    scheme = parsed.scheme or "http"
    port = f":{parsed.port}" if parsed.port else ""
    cfg: dict[str, str] = {"server": f"{scheme}://{parsed.hostname}{port}"}
    if parsed.username:
        cfg["username"] = parsed.username
    if parsed.password:
        cfg["password"] = parsed.password
    return cfg


def normalize_playwright_cookies(raw_credentials: dict[str, Any] | list[Any]) -> list[dict[str, Any]]:
    """Normalize Cookie-Editor / browser-exported cookies for Playwright add_cookies()."""
    raw_list = raw_credentials if isinstance(raw_credentials, list) else raw_credentials.get("cookies", [])
    if not isinstance(raw_list, list) or not raw_list:
        raise PublishError("TikTok Playwright credentials contain no cookies list")

    same_site_map = {
        "no_restriction": "None",
        "none": "None",
        "lax": "Lax",
        "strict": "Strict",
    }

    normalized: list[dict[str, Any]] = []
    for item in raw_list:
        if not isinstance(item, dict) or not item.get("name"):
            continue
        cookie: dict[str, Any] = {
            "name": str(item["name"]),
            "value": str(item.get("value", "")),
            "domain": str(item.get("domain") or ".tiktok.com"),
            "path": str(item.get("path") or "/"),
            "httpOnly": bool(item.get("httpOnly", False)),
            "secure": bool(item.get("secure", True)),
        }
        raw_ss = str(item.get("sameSite") or "").lower()
        if raw_ss in same_site_map:
            cookie["sameSite"] = same_site_map[raw_ss]
        exp = item.get("expirationDate") or item.get("expires")
        if isinstance(exp, (int, float)) and exp > 0:
            cookie["expires"] = float(exp)
        normalized.append(cookie)

    if not normalized:
        raise PublishError("No valid TikTok cookies found after normalization")
    return normalized


class TikTokWebPublisher(BasePublisher):
    """Automates video publishing via TikTok Studio Web using decrypted session cookies.

    NOTE: On CAPTCHA or login challenge, immediately captures a PNG screenshot and raises
    PublishError (never attempts to bypass CAPTCHA) so the user is alerted via Telegram.
    """

    mode = "tiktok_playwright"

    def __init__(self, headless: bool = True, timeout_ms: int = 90000) -> None:
        self.headless = headless
        self.timeout_ms = timeout_ms

    def publish(self, ctx: PublishContext) -> PublishResult:
        if not ctx.local_video_path or not ctx.local_video_path.exists():
            raise PublishError("TikTok Playwright publisher requires a local final.mp4 file")

        cookies = normalize_playwright_cookies(ctx.credentials)
        proxy_cfg = parse_proxy_config(ctx.proxy_url)

        try:
            from playwright.sync_api import sync_playwright
        except ImportError as exc:
            raise PublishError("playwright is not installed") from exc

        screenshot_dir = ctx.work_dir or ctx.local_video_path.parent
        screenshot_path = screenshot_dir / f"tiktok_error_{ctx.post_id}.png"

        with sync_playwright() as p:
            launch_kwargs: dict[str, Any] = {
                "headless": self.headless,
                "args": ["--disable-blink-features=AutomationControlled", "--no-sandbox"],
            }
            if proxy_cfg:
                launch_kwargs["proxy"] = proxy_cfg

            browser = p.chromium.launch(**launch_kwargs)
            try:
                context = browser.new_context(
                    user_agent=DEFAULT_USER_AGENT,
                    viewport={"width": 1366, "height": 900},
                    locale="en-US",
                )
                context.add_cookies(cookies)
                page = context.new_page()
                page.set_default_timeout(self.timeout_ms)

                # Apply playwright-stealth if installed
                try:
                    from playwright_stealth import stealth_sync  # type: ignore[import-not-found]

                    stealth_sync(page)
                except Exception:
                    pass

                logger.info("[tiktok_web] Opening TikTok Studio Upload for post %s...", ctx.post_id)
                page.goto(TIKTOK_STUDIO_UPLOAD_URL, wait_until="domcontentloaded")
                page.wait_for_timeout(3000)

                # Detect login redirect or CAPTCHA gate immediately
                if "/login" in page.url.lower():
                    page.screenshot(path=str(screenshot_path), full_page=True)
                    raise PublishError(
                        "TikTok session cookies expired (redirected to /login). Please refresh cookies.",
                        screenshot_path=screenshot_path,
                    )

                if self._has_captcha_gate(page):
                    page.screenshot(path=str(screenshot_path), full_page=True)
                    raise PublishError(
                        "TikTok CAPTCHA / anti-bot verification gate detected. Manual action required.",
                        screenshot_path=screenshot_path,
                    )

                # Upload MP4 via file input
                file_input = page.locator("input[type='file']").first
                file_input.set_input_files(str(ctx.local_video_path))
                logger.info("[tiktok_web] Uploaded %s; waiting for caption editor...", ctx.local_video_path.name)

                # Wait for caption editor and fill caption
                caption_box = page.locator("[contenteditable='true']").first
                caption_box.wait_for(state="visible", timeout=self.timeout_ms)
                caption_box.click()
                page.keyboard.press("Control+A")
                page.keyboard.press("Backspace")
                caption_box.type(ctx.caption, delay=15)

                # Wait briefly for upload processing to finish, then click Post
                post_btn = page.locator(
                    "button[data-e2e='post_video_button'], button:has-text('Post'), button:has-text('Đăng')"
                ).first
                post_btn.wait_for(state="visible", timeout=self.timeout_ms)
                post_btn.click()

                page.wait_for_timeout(5000)
                if self._has_captcha_gate(page):
                    page.screenshot(path=str(screenshot_path), full_page=True)
                    raise PublishError(
                        "TikTok CAPTCHA triggered after clicking Post. Manual verification required.",
                        screenshot_path=screenshot_path,
                    )

                return PublishResult(
                    status="PUBLISHED",
                    message="Published to TikTok Studio Web via Playwright",
                )
            except PublishError:
                raise
            except Exception as exc:
                try:
                    if "page" in locals():
                        page.screenshot(path=str(screenshot_path), full_page=True)
                except Exception:
                    screenshot_path = None
                raise PublishError(
                    f"TikTok Playwright publish failed: {exc}",
                    screenshot_path=screenshot_path if screenshot_path and screenshot_path.exists() else None,
                ) from exc
            finally:
                browser.close()

    @staticmethod
    def _has_captcha_gate(page: Any) -> bool:
        try:
            captcha_loc = page.locator(
                "#captcha_container, .captcha_verify_container, iframe[src*='captcha'], [class*='captcha']"
            )
            return captcha_loc.count() > 0 and captcha_loc.first.is_visible()
        except Exception:
            return False
