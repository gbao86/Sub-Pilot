"""Primary Douyin downloader provider: zsangtao.com/douyin/."""

import base64
import logging
import re
from typing import Optional
from urllib.parse import parse_qs, urlparse

from bs4 import BeautifulSoup

from backend.services.downloaders.base import BaseDownloader, DownloaderError, VideoInfo

logger = logging.getLogger(__name__)

ZSANGTAO_BASE_URL = "https://zsangtao.com/douyin/"
ZSANGTAO_CHECK_URL = "https://zsangtao.com/wp-content/plugins/snaptik-zsangtao/api/check.php"
ZSANGTAO_API_URL = "https://zsangtao.com/wp-content/plugins/snaptik-zsangtao/api/tiktok.php"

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

    Uses curl_cffi (Chrome TLS impersonation) to call zsangtao's 2-step session API:
      1. GET  /wp-content/plugins/snaptik-zsangtao/api/check.php  (acquire session token)
      2. POST /wp-content/plugins/snaptik-zsangtao/api/tiktok.php ({"url": ..., "mode": "D10"})
    Falls back to Playwright if anti-bot/Cloudflare blocks the HTTP client.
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
        clean_url = url.split("?")[0].strip()

        try:
            return self._extract_via_http(clean_url)
        except Exception as http_exc:
            logger.warning("[zsangtao] HTTP extraction failed: %s", http_exc)
            if not self.allow_playwright_fallback:
                raise DownloaderError(f"zsangtao HTTP failed: {http_exc}") from http_exc

        try:
            return self._extract_via_playwright(clean_url)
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

        # Step 1: Acquire session token cookie via check.php
        check_resp = session.get(ZSANGTAO_CHECK_URL, headers=headers, timeout=self.timeout)
        if check_resp.status_code in (403, 429, 503):
            raise DownloaderError(f"Blocked on check.php (HTTP {check_resp.status_code})")
        check_resp.raise_for_status()

        # Step 2: Call tiktok.php JSON API (mode D10 for Douyin, T10 for TikTok)
        mode = "D10" if "douyin.com" in url.lower() else "T10"
        api_headers = {
            **headers,
            "Content-Type": "application/json",
            "Accept": "application/json, text/javascript, */*; q=0.01",
            "X-Requested-With": "XMLHttpRequest",
        }

        resp = session.post(
            ZSANGTAO_API_URL,
            json={"url": url, "mode": mode},
            headers=api_headers,
            timeout=self.timeout,
        )
        if resp.status_code in (403, 429, 503):
            raise DownloaderError(f"Blocked on tiktok.php (HTTP {resp.status_code})")
        resp.raise_for_status()

        data = resp.json()
        if not isinstance(data, dict) or data.get("error"):
            raise DownloaderError(f"zsangtao API error: {data}")

        video_url = (
            data.get("video_hd")
            or data.get("hd_url")
            or data.get("hd")
            or data.get("video")
        )
        if not isinstance(video_url, str) or not video_url.startswith("http"):
            raise DownloaderError(f"zsangtao API response missing valid video URL: {data}")

        # Unwrap zsangtao download.php?token=<base64_cdn_url> to direct CDN URL so streaming doesn't hit 403
        if "download.php" in video_url and "token=" in video_url:
            qs = parse_qs(urlparse(video_url).query)
            raw_token = (qs.get("token") or [""])[0]
            if raw_token:
                try:
                    padded = raw_token + "=" * (-len(raw_token) % 4)
                    decoded = base64.b64decode(padded).decode("utf-8", errors="ignore").strip()
                    if decoded.startswith("http"):
                        video_url = decoded
                except Exception:
                    pass

        raw_desc = str(data.get("desc") or data.get("title") or "")
        # Normalize multi-line whitespace and trailing duration markers like "0:21"
        title = re.sub(r"\s+", " ", raw_desc).strip()
        title = re.sub(r"\s+\d{1,2}:\d{2}$", "", title).strip()

        audio_url = data.get("music")
        if not isinstance(audio_url, str) or not audio_url.startswith("http"):
            audio_url = None

        cover_url = data.get("dynamic_cover") or data.get("cover")
        if not isinstance(cover_url, str) or not cover_url.startswith("http"):
            cover_url = None

        return VideoInfo(
            video_url=video_url,
            audio_url=audio_url,
            title=title,
            provider=self.name,
            cover_url=cover_url,
        )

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

        for src_tag in soup.select("video[src], video source[src]"):
            src = str(src_tag.get("src", "")).strip()
            if src.startswith("http"):
                video_candidates.append((25, src))

        if not video_candidates:
            raise DownloaderError("No HD MP4 link found in zsangtao HTML")

        video_candidates.sort(key=lambda item: item[0], reverse=True)
        return VideoInfo(
            video_url=video_candidates[0][1],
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
                page.locator("#url").fill(url)
                page.locator("#btnDownload").click()
                page.wait_for_selector("#download a[href*='download.php'], #download a[href*='mp4']", timeout=25000)
                html = page.locator("#download").inner_html()
                return self._parse_html_links(html)
            finally:
                browser.close()
