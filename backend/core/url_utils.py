"""Lightweight URL sanitization and source platform detection (zero heavy deps)."""

import re
from typing import Literal
from urllib.parse import urlparse

SourcePlatform = Literal["auto", "douyin", "tiktok", "youtube", "facebook", "instagram", "x"]

URL_REGEX = re.compile(r"https?://[^\s]+")
TRAILING_PUNCTUATION = "\"')]}.,!?;:。，！？》】"


def detect_source_platform(url: str) -> SourcePlatform:
    """Detect source platform from a sanitized URL's hostname."""
    host = (urlparse(url).hostname or "").lower()
    if any(d in host for d in ("douyin.com", "iesdouyin.com")):
        return "douyin"
    if "tiktok.com" in host:
        return "tiktok"
    if any(d in host for d in ("youtube.com", "youtu.be")):
        return "youtube"
    if any(d in host for d in ("facebook.com", "fb.watch", "fb.com")):
        return "facebook"
    if any(d in host for d in ("instagram.com", "instagr.am")):
        return "instagram"
    if any(d in host for d in ("x.com", "twitter.com", "t.co")):
        return "x"
    return "auto"


def sanitize_url(raw_text: str) -> str:
    """Extract the first clean HTTP(S) URL from raw Douyin share text."""
    if not raw_text or not raw_text.strip():
        raise ValueError("Input URL text is empty")

    match = URL_REGEX.search(raw_text)
    if not match:
        raise ValueError(f"No valid http(s) URL found in input: {raw_text!r}")

    cleaned = match.group(0).rstrip(TRAILING_PUNCTUATION)
    if not cleaned:
        raise ValueError(f"Sanitized URL is empty from input: {raw_text!r}")
    return cleaned
