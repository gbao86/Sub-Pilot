"""Primary Douyin downloader provider: zsangtao.com/douyin/."""

import logging
import re
from typing import Any, Optional
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from backend.services.downloaders.base import BaseDownloader, DownloaderError, VideoInfo

logger = logging.getLogger(__name__)

ZSANGTAO_BASE_URL = "https://zsangtao.com/douyin/"
DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)


def _score_video_link(href: str, label: str) -> int:
    """Rank candidate download links, strongly preferring HD watermark-free MP4."""
    text = f"{label} {href}".lower()
    score = 0
    if any(k in text for k in ("hd", "1080", "high", "ultra", "no watermark", "khong logo", "không logo")):
        score += 50
    if "mp4" in text or "video" in text or "download" in text:
        score += 20
    if any(k in text for k in ("mp3", "audio", "nhạc", "music")):
        score -= 100
    if "watermark" in text and "no watermark" not in text:
        score -= 40
    return score


class ZsangtaoDownloader(BaseDownloader):
    """Extracts HD watermark-free Douyin videos via zsangtao.com/douyin/.

    Uses curl_cffi (Chrome TLS impersonation) first, with automatic Playwright
    fallback if Cloudflare/anti-bot or JS rendering blocks the HTTP client.
    """

    name = "zsangtao"
    cooldown_seconds = 6.0

    def __init__(
        self,
        cooldown_seconds: Optional[float] = None,
        timeout: float = 30.0,
        allow_playwright_fallback: bool = True,
    ) -> None:
        super().__init__(cooldown_seconds=cooldown_seconds)
        self.timeout = timeout
        self.allow_playwright_fallback = allow_playwright_fallback

    def extract(self, url: str) -> VideoInfo:
        self._enforce_cooldown()

        try:
            return self._extract_via_http(url)
        except Exception as http_exc:
            logger.warning("[zsangtao] HTTP extraction failed: %s", http_exc)
            if not self.allow_playwright_fallback:
                raise DownloaderError(f"zsangtao HTTP failed: {http_exc}") from http_exc

        try:
            return self._extract_via_playwright(url)
        except Exception as pw_exc:
            raise DownloaderError(f"zsangtao failed (HTTP & Playwright): {pw_exc}") from pw_exc

    def _extract_via_http(self, url: str) -> VideoInfo:
        try:
            from curl_cffi import requests as curl_requests
        except ImportError as exc:
            raise DownloaderError("curl_cffi is not installed") from exc

        session = curl_requests.Session(impersonate="chrome124")
        headers = {
            "User-Agent": DEFAULT_USER_AGENT,
            "Referer": ZSANGTAO_BASE_URL,
            "Origin": "https://zsangtao.com",
            "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
        }

        # Step 1: Load landing page to acquire session cookies & hidden form fields/nonce
        landing = session.get(ZSANGTAO_BASE_URL, headers=headers, timeout=self.timeout)
        if landing.status_code in (403, 429, 503):
            raise DownloaderError(f"Blocked by anti-bot (HTTP {landing.status_code})")
        landing.raise_for_status()

        soup = BeautifulSoup(landing.text, "html.parser")
        form = soup.find("form")
        action_url = ZSANGTAO_BASE_URL
        payload: dict[str, Any] = {}

        if form:
            if form.get("action"):
                action_url = urljoin(ZSANGTAO_BASE_URL, str(form["action"]))
            for inp in form.find_all("input"):
                raw_name = inp.get("name")
                if not raw_name:
                    continue
                name = str(raw_name)
                raw_type = inp.get("type")
                input_type = (raw_type if isinstance(raw_type, str) else "text").lower()
                if input_type in ("text", "url", "search"):
                    payload[name] = url
                else:
                    payload[name] = inp.get("value", "")

        # Ensure common parameter names are populated if form was JS-driven
        if url not in payload.values():
            payload.setdefault("url", url)
            payload.setdefault("q", url)

        # Also check for WordPress/AJAX endpoints referenced in inline scripts
        ajax_match = re.search(r"['\"]([^'\"]*(?:ajax|api|download|douyin)[^'\"]*)['\"]", landing.text, re.I)
        candidate_endpoints = [action_url]
        if ajax_match:
            candidate_url = urljoin(ZSANGTAO_BASE_URL, ajax_match.group(1))
            if candidate_url not in candidate_endpoints and "zsangtao.com" in candidate_url:
                candidate_endpoints.append(candidate_url)

        post_headers = {
            **headers,
            "X-Requested-With": "XMLHttpRequest",
            "Accept": "application/json, text/html, */*;q=0.8",
        }

        last_error: Optional[Exception] = None
        for endpoint in candidate_endpoints:
            try:
                resp = session.post(endpoint, data=payload, headers=post_headers, timeout=self.timeout)
                if resp.status_code in (403, 429, 503):
                    raise DownloaderError(f"Blocked on POST (HTTP {resp.status_code})")
                resp.raise_for_status()
                return self._parse_response(resp.text, resp.headers.get("content-type", ""))
            except Exception as exc:
                last_error = exc
                continue

        raise DownloaderError(f"No downloadable media found from zsangtao HTTP response: {last_error}")

    def _parse_response(self, body: str, content_type: str) -> VideoInfo:
        """Parse JSON or HTML response returned by zsangtao.com."""
        # Try JSON first
        if "json" in content_type.lower() or body.lstrip().startswith("{"):
            import json

            try:
                data = json.loads(body)
            except json.JSONDecodeError:
                data = None
            if isinstance(data, dict):
                html_blob = data.get("data") or data.get("html")
                if isinstance(html_blob, str) and "<a" in html_blob:
                    return self._parse_html_links(html_blob, title=str(data.get("title") or ""))
                video_url = (
                    data.get("hd_url")
                    or data.get("hdplay")
                    or data.get("video_url")
                    or data.get("play")
                    or data.get("url")
                )
                if isinstance(video_url, str) and video_url.startswith("http"):
                    return VideoInfo(
                        video_url=video_url,
                        audio_url=data.get("audio_url") or data.get("music"),
                        title=str(data.get("title") or data.get("desc") or "").strip(),
                        provider=self.name,
                    )

        return self._parse_html_links(body)

    def _parse_html_links(self, html: str, title: str = "") -> VideoInfo:
        soup = BeautifulSoup(html, "html.parser")
        if not title:
            title_el = soup.select_one("h1, h2, h3, .video-title, .title, .desc, p.description")
            if title_el:
                title = title_el.get_text(" ", strip=True)

        video_candidates: list[tuple[int, str]] = []
        audio_url: Optional[str] = None

        for a_tag in soup.find_all("a", href=True):
            href = str(a_tag["href"]).strip()
            if not href.startswith("http"):
                continue
            label = a_tag.get_text(" ", strip=True)
            lower_combo = f"{label} {href}".lower()
            if any(k in lower_combo for k in ("mp3", "audio", "nhạc", "music")) and not audio_url:
                audio_url = href
                continue
            if any(k in lower_combo for k in ("mp4", "video", "hd", "download", "douyinvod", "snssdk")):
                video_candidates.append((_score_video_link(href, label), href))

        # Also check <video><source src="...">
        for src_tag in soup.select("video[src], video source[src]"):
            src = str(src_tag.get("src", "")).strip()
            if src.startswith("http"):
                video_candidates.append((25, src))

        if not video_candidates:
            raise DownloaderError("No HD MP4 link found in zsangtao HTML")

        video_candidates.sort(key=lambda item: item[0], reverse=True)
        best_url = video_candidates[0][1]

        return VideoInfo(
            video_url=best_url,
            audio_url=audio_url,
            title=title,
            provider=self.name,
        )

    def _extract_via_playwright(self, url: str) -> VideoInfo:
        try:
            from playwright.sync_api import sync_playwright
        except ImportError as exc:
            raise DownloaderError("Playwright is not installed for zsangtao fallback") from exc

        logger.info("[zsangtao] Falling back to Playwright headless Chromium...")
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            try:
                context = browser.new_context(user_agent=DEFAULT_USER_AGENT)
                page = context.new_page()
                page.goto(ZSANGTAO_BASE_URL, wait_until="domcontentloaded", timeout=int(self.timeout * 1000))

                input_locator = page.locator("input[type='text'], input[type='url'], input[name='url'], input[name='q']").first
                input_locator.fill(url)

                submit_locator = page.locator("button[type='submit'], input[type='submit'], button:has-text('Download'), button:has-text('Tải')").first
                submit_locator.click()

                page.wait_for_selector("a[href*='mp4'], a[href*='download'], video source, video[src]", timeout=20000)
                html = page.content()
                return self._parse_html_links(html)
            finally:
                browser.close()
