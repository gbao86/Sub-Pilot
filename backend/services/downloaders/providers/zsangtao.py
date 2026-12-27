"""Primary Douyin/TikTok downloader provider: zsangtao.com.

Dynamically discovers active server modes (`D*` / `T*`) from the live page & check.php,
and uses Playwright network interception as a server-agnostic fallback so random server
IDs (D2, D10, D33, ...) are captured automatically without hardcoding.
"""

import base64
import logging
import re
import time
from typing import Any, Optional
from urllib.parse import parse_qs, urlparse

from bs4 import BeautifulSoup

from backend.services.downloaders.base import BaseDownloader, DownloaderError, VideoInfo

logger = logging.getLogger(__name__)

ZSANGTAO_DOUYIN_URL = "https://zsangtao.com/douyin/"
ZSANGTAO_TIKTOK_URL = "https://zsangtao.com/tiktok/"
ZSANGTAO_BASE_URL = ZSANGTAO_DOUYIN_URL  # backward-compatible alias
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
    if any(k in text for k in ("hd", "1080", "high", "ultra", "no watermark", "khong logo", "không logo", "chất lượng cao")):
        score += 50
    if "mp4" in text or "video" in text or "download" in text or "douyinvod" in text or "snssdk" in text:
        score += 20
    if any(k in text for k in ("mp3", "audio", "nhạc", "music")):
        score -= 100
    if "watermark" in text and "no watermark" not in text:
        score -= 40
    return score


def _unwrap_zsangtao_url(video_url: str) -> str:
    """Unwrap zsangtao download.php?token=<base64_cdn_url> to a direct CDN URL when possible."""
    if "download.php" in video_url and "token=" in video_url:
        qs = parse_qs(urlparse(video_url).query)
        raw_token = (qs.get("token") or [""])[0]
        if raw_token:
            try:
                padded = raw_token + "=" * (-len(raw_token) % 4)
                decoded = base64.b64decode(padded).decode("utf-8", errors="ignore").strip()
                if decoded.startswith("http"):
                    return decoded
            except Exception:
                pass
    return video_url


def _extract_modes_from_text(text: str, prefix: str) -> list[str]:
    """Dynamically extract server mode codes (e.g., D2, D10, D33) from HTML/JS text."""
    found: list[str] = []
    patterns = (
        rf'mode["\']?\s*[:=]\s*["\']({prefix}\d+)["\']',
        rf'data-mode\s*=\s*["\']({prefix}\d+)["\']',
        rf'value\s*=\s*["\']({prefix}\d+)["\']',
    )
    for pat in patterns:
        for match in re.findall(pat, text or "", flags=re.IGNORECASE):
            code = match.upper()
            if code not in found:
                found.append(code)
    return found


def _extract_modes_from_check_json(data: Any, prefix: str) -> list[str]:
    """Pull any server/mode hints returned by check.php JSON."""
    found: list[str] = []
    if not isinstance(data, dict):
        return found
    for key in ("mode", "default_mode", "server"):
        val = data.get(key)
        if isinstance(val, str) and val.upper().startswith(prefix) and val.upper() not in found:
            found.append(val.upper())
    modes_val = data.get("modes")
    if isinstance(modes_val, list):
        for item in modes_val:
            if isinstance(item, str) and item.upper().startswith(prefix) and item.upper() not in found:
                found.append(item.upper())
    return found


class ZsangtaoDownloader(BaseDownloader):
    """Extracts HD watermark-free Douyin/TikTok videos via zsangtao.com.

    Strategy:
      1. Dynamic HTTP flow: load page + check.php to discover live mode codes, then call
         tiktok.php without relying on hardcoded server IDs.
      2. Server-agnostic Playwright fallback: intercept any tiktok.php / api JSON network
         response directly as ZSangTao's own frontend selects a random server (D2, D33, ...).
    """

    name = "zsangtao"
    cooldown_seconds = 6.0

    def __init__(
        self,
        cooldown_seconds: Optional[float] = None,
        timeout: float = 45.0,
        allow_playwright_fallback: bool = True,
    ) -> None:
        super().__init__(cooldown_seconds=cooldown_seconds)
        self.timeout = timeout
        self.allow_playwright_fallback = allow_playwright_fallback

    def extract(self, url: str) -> VideoInfo:
        self._enforce_cooldown()
        clean_url = url.split("?")[0].strip()

        http_exc: Optional[Exception] = None
        try:
            return self._extract_via_http(clean_url)
        except Exception as exc:
            http_exc = exc
            logger.warning("[zsangtao] HTTP extraction failed: %s", exc)
            if not self.allow_playwright_fallback:
                raise DownloaderError(f"zsangtao HTTP failed: {exc}") from exc

        try:
            return self._extract_via_playwright(clean_url)
        except Exception as pw_exc:
            raise DownloaderError(f"zsangtao failed (HTTP: {http_exc} | Playwright: {pw_exc})") from pw_exc

    def _parse_api_json(self, raw_json: Any) -> Optional[VideoInfo]:
        """Parse a ZSangTao JSON API payload into VideoInfo regardless of server ID."""
        if not isinstance(raw_json, dict) or raw_json.get("error"):
            return None

        payload = raw_json.get("data") if isinstance(raw_json.get("data"), dict) else raw_json
        if not isinstance(payload, dict):
            return None

        candidate_url = (
            payload.get("video_hd")
            or payload.get("hd_url")
            or payload.get("hd")
            or payload.get("video")
            or payload.get("play")
            or payload.get("download_url")
            or payload.get("url")
        )
        if not isinstance(candidate_url, str) or not candidate_url.startswith("http"):
            return None

        video_url = _unwrap_zsangtao_url(candidate_url)
        raw_desc = str(payload.get("desc") or payload.get("title") or "")
        title = re.sub(r"\s+", " ", raw_desc).strip()
        title = re.sub(r"\s+\d{1,2}:\d{2}$", "", title).strip()

        audio_url = payload.get("music")
        if not isinstance(audio_url, str) or not audio_url.startswith("http"):
            audio_url = None

        cover_url = payload.get("dynamic_cover") or payload.get("cover")
        if not isinstance(cover_url, str) or not cover_url.startswith("http"):
            cover_url = None

        return VideoInfo(
            video_url=video_url,
            audio_url=audio_url,
            title=title,
            provider=self.name,
            cover_url=cover_url,
        )

    def _extract_via_http(self, url: str) -> VideoInfo:
        try:
            from curl_cffi import requests as curl_requests
        except ImportError as exc:
            raise DownloaderError("curl_cffi is not installed") from exc

        is_douyin = "douyin.com" in url.lower()
        page_url = ZSANGTAO_DOUYIN_URL if is_douyin else ZSANGTAO_TIKTOK_URL
        prefix = "D" if is_douyin else "T"

        session = curl_requests.Session(impersonate="chrome124")
        headers = {
            "User-Agent": DEFAULT_USER_AGENT,
            "Referer": page_url,
            "Origin": "https://zsangtao.com",
            "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
        }

        discovered_modes: list[str] = []

        # Step 0: Fetch page HTML to acquire real cookies & discover any configured server modes
        try:
            page_resp = session.get(page_url, headers=headers, timeout=self.timeout)
            if page_resp.status_code == 200:
                for m in _extract_modes_from_text(page_resp.text, prefix):
                    if m not in discovered_modes:
                        discovered_modes.append(m)
        except Exception as exc:
            logger.debug("[zsangtao] Page mode discovery skipped: %s", exc)

        # Step 1: Acquire session token cookie via check.php and inspect for dynamic server mode
        check_resp = session.get(ZSANGTAO_CHECK_URL, headers=headers, timeout=self.timeout)
        if check_resp.status_code in (403, 429, 503):
            raise DownloaderError(f"Blocked on check.php (HTTP {check_resp.status_code})")
        check_resp.raise_for_status()
        try:
            for m in _extract_modes_from_check_json(check_resp.json(), prefix):
                if m not in discovered_modes:
                    discovered_modes.insert(0, m)
        except Exception:
            pass

        # Build deduplicated dynamic candidate list: discovered modes -> omit mode -> safe defaults
        candidates: list[Optional[str]] = list(discovered_modes)
        candidates.append(None)  # let backend choose its own active server automatically
        for fallback_mode in (("D10", "D2") if is_douyin else ("T10",)):
            if fallback_mode not in candidates:
                candidates.append(fallback_mode)

        api_headers = {
            **headers,
            "Content-Type": "application/json",
            "Accept": "application/json, text/javascript, */*; q=0.01",
            "X-Requested-With": "XMLHttpRequest",
        }

        mode_errors: list[str] = []
        for mode in candidates:
            label = mode if mode is not None else "auto"
            body: dict[str, Any] = {"url": url} if mode is None else {"url": url, "mode": mode}
            try:
                resp = session.post(
                    ZSANGTAO_API_URL,
                    json=body,
                    headers=api_headers,
                    timeout=self.timeout,
                )
                if resp.status_code in (403, 429, 503):
                    mode_errors.append(f"{label}: HTTP {resp.status_code}")
                    continue
                resp.raise_for_status()

                raw_json = resp.json()
                info = self._parse_api_json(raw_json)
                if info is not None:
                    logger.info("[zsangtao] Extracted via HTTP (mode=%s)", label)
                    return info
                mode_errors.append(f"{label}: {str(raw_json)[:180]}")
            except Exception as exc:
                logger.warning("[zsangtao] Mode '%s' failed: %s", label, exc)
                mode_errors.append(f"{label}: {exc}")

        raise DownloaderError(f"zsangtao API failed across modes {candidates}: {'; '.join(mode_errors)}")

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
            # Ignore internal navigation links on zsangtao.com (except download.php)
            parsed = urlparse(href)
            if parsed.netloc.lower().endswith("zsangtao.com") and "download.php" not in parsed.path.lower():
                continue

            label = a_tag.get_text(" ", strip=True)
            lower_combo = f"{label} {href}".lower()
            if any(k in lower_combo for k in ("mp3", "audio", "nhạc", "music")) and not audio_url:
                audio_url = _unwrap_zsangtao_url(href)
                continue
            if any(k in lower_combo for k in ("mp4", "video", "hd", "download", "douyinvod", "snssdk", "chất lượng cao")):
                video_candidates.append((_score_video_link(href, label), _unwrap_zsangtao_url(href)))

        for src_tag in soup.select("video[src], video source[src]"):
            src = str(src_tag.get("src", "")).strip()
            if src.startswith("http"):
                video_candidates.append((25, _unwrap_zsangtao_url(src)))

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

        page_url = ZSANGTAO_DOUYIN_URL if "douyin.com" in url.lower() else ZSANGTAO_TIKTOK_URL
        logger.info("[zsangtao] Falling back to Playwright with network interception...")

        intercepted: dict[str, Optional[VideoInfo]] = {"info": None}

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            try:
                context = browser.new_context(user_agent=DEFAULT_USER_AGENT)
                page = context.new_page()

                def _on_response(response: Any) -> None:
                    if intercepted["info"] is not None:
                        return
                    try:
                        r_url = str(response.url or "").lower()
                        if "tiktok.php" in r_url or ("/api/" in r_url and "check.php" not in r_url):
                            if response.status == 200:
                                data = response.json()
                                parsed = self._parse_api_json(data)
                                if parsed is not None:
                                    logger.info("[zsangtao] Captured video via intercepted response: %s", r_url)
                                    intercepted["info"] = parsed
                    except Exception:
                        pass

                page.on("response", _on_response)
                page.goto(page_url, wait_until="domcontentloaded", timeout=int(self.timeout * 1000))
                page.locator("#url").fill(url)
                page.locator("#btnDownload").click()

                deadline = time.monotonic() + 35.0
                dom_selector = (
                    "#download a[href*='download.php'], "
                    "#download a[href*='douyinvod'], "
                    "#download a[href*='snssdk'], "
                    "#download a[href*='mp4']"
                )

                while time.monotonic() < deadline:
                    if intercepted["info"] is not None:
                        return intercepted["info"]

                    try:
                        if page.locator(dom_selector).count() > 0:
                            html = page.locator("#download").inner_html()
                            return self._parse_html_links(html)

                        # Catch any external download link rendered in #download regardless of server naming
                        external_links = page.locator("#download a[href^='http']")
                        count = external_links.count()
                        if count > 0:
                            html = page.locator("#download").inner_html()
                            try:
                                return self._parse_html_links(html)
                            except DownloaderError:
                                pass
                    except Exception:
                        pass

                    page.wait_for_timeout(500)

                if intercepted["info"] is not None:
                    return intercepted["info"]

                raise DownloaderError("Timed out (35s) waiting for ZSangTao API response or MP4 link")
            finally:
                browser.close()
