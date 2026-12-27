"""Unit tests for Milestone 4: Multi-Platform Publishers, Telegram Notifier & Scheduler."""

from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

import httpx
import pytest

from backend.core.crypto import decrypt_json, encrypt_json, generate_encryption_key
from backend.services.publisher.base import (
    BasePublisher,
    PublishContext,
    PublishError,
    PublishResult,
)
from backend.services.publisher.notifier import TelegramNotifier
from backend.services.publisher.platforms.facebook_reels import FacebookReelsPublisher
from backend.services.publisher.platforms.tiktok_api import TikTokApiDraftPublisher
from backend.services.publisher.platforms.tiktok_web import (
    normalize_playwright_cookies,
    parse_proxy_config,
)
from backend.services.publisher.platforms.tiktok_zernio import (
    TikTokZernioPublisher,
    list_zernio_tiktok_accounts,
)
from backend.services.publisher.scheduler import cleanup_old_media, process_due_posts


def test_modal_isolation_includes_publisher_layer() -> None:
    """backend/services/publisher/ must NEVER import modal."""
    pub_dir = Path(__file__).resolve().parent.parent / "services" / "publisher"
    for py_file in pub_dir.rglob("*.py"):
        content = py_file.read_text(encoding="utf-8")
        assert "import modal" not in content, f"Forbidden modal import in {py_file}"
        assert "from modal" not in content, f"Forbidden modal import in {py_file}"


def test_facebook_reels_3step_flow(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[tuple[str, dict[str, Any]]] = []

    class FakeClient:
        def __init__(self, *args: Any, **kwargs: Any) -> None:
            pass

        def __enter__(self) -> "FakeClient":
            return self

        def __exit__(self, *args: Any) -> None:
            pass

        def post(self, url: str, data: Optional[dict[str, Any]] = None, headers: Optional[dict[str, str]] = None):
            calls.append((url, data or headers or {}))
            if data and data.get("upload_phase") == "start":
                return httpx.Response(200, json={"video_id": "fb_vid_123", "upload_url": "https://rupload.facebook.com/upload/fb_vid_123"})
            if "rupload.facebook.com" in url:
                assert headers and headers.get("file_url") == "https://b2.example/final.mp4"
                return httpx.Response(200, json={"success": True})
            if data and data.get("upload_phase") == "finish":
                assert data["video_state"] == "PUBLISHED"
                assert data["video_id"] == "fb_vid_123"
                return httpx.Response(200, json={"success": True})
            raise AssertionError(f"Unexpected call: {url}")

    monkeypatch.setattr(httpx, "Client", FakeClient)

    pub = FacebookReelsPublisher()
    ctx = PublishContext(
        post_id="p1",
        job_id="j1",
        channel_id="c1",
        channel_name="My FB Page",
        publish_mode="facebook_reels_api",
        caption="Check out this reel #viral",
        video_url="https://b2.example/final.mp4",
        credentials={"page_id": "999", "page_access_token": "EAAG_TEST"},
    )
    res = pub.publish(ctx)
    assert res.status == "PUBLISHED"
    assert res.platform_post_id == "fb_vid_123"
    assert len(calls) == 3


def test_tiktok_api_direct_post_with_caption_and_auto_refresh(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    local_mp4 = tmp_path / "final.mp4"
    local_mp4.write_bytes(b"0000ftypmp42testbytes")

    monkeypatch.setattr(
        "backend.services.publisher.platforms.tiktok_api.refresh_oauth_token",
        lambda rt: {"access_token": "act.new_token", "refresh_token": rt, "expires_at": 9999999999},
    )

    seen_urls: list[str] = []

    class FakeClient:
        def __init__(self, *args: Any, **kwargs: Any) -> None:
            pass

        def __enter__(self) -> "FakeClient":
            return self

        def __exit__(self, *args: Any) -> None:
            pass

        def post(self, url: str, headers: dict[str, str], json: dict[str, Any]):
            seen_urls.append(url)
            assert headers["Authorization"] == "Bearer act.new_token"
            if "creator_info/query" in url:
                return httpx.Response(
                    200,
                    json={
                        "data": {"privacy_level_options": ["PUBLIC_TO_EVERYONE", "SELF_ONLY"]},
                        "error": {"code": "ok"},
                    },
                )
            assert "post/publish/video/init" in url
            assert json["post_info"]["title"] == "Auto caption #fyp"
            assert json["post_info"]["privacy_level"] == "PUBLIC_TO_EVERYONE"
            assert json["source_info"]["source"] == "FILE_UPLOAD"
            return httpx.Response(
                200,
                json={
                    "data": {"publish_id": "v_direct_888", "upload_url": "https://upload.tiktokapis.com/put/1"},
                    "error": {"code": "ok"},
                },
            )

        def put(self, url: str, content: bytes, headers: dict[str, str]):
            assert len(content) == local_mp4.stat().st_size
            return httpx.Response(201, text="OK")

    monkeypatch.setattr(httpx, "Client", FakeClient)

    pub = TikTokApiDraftPublisher()
    ctx = PublishContext(
        post_id="p2",
        job_id="j2",
        channel_id="c2",
        channel_name="TikTok Direct Channel",
        publish_mode="tiktok_api_draft",
        caption="Auto caption #fyp",
        video_url="https://b2.example/final.mp4",
        local_video_path=local_mp4,
        credentials={"access_token": "act.old", "refresh_token": "rft.123", "expires_at": 1},
    )
    res = pub.publish(ctx)
    assert res.status == "PUBLISHED"
    assert res.platform_post_id == "v_direct_888"
    assert res.updated_credentials and res.updated_credentials["access_token"] == "act.new_token"
    assert any("post/publish/video/init" in u for u in seen_urls)


def test_tiktok_api_sandbox_self_only_retry_and_draft_fallback(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    local_mp4 = tmp_path / "final.mp4"
    local_mp4.write_bytes(b"0000ftypmp42testbytes")

    # Case 1: Unaudited sandbox rejects PUBLIC_TO_EVERYONE -> retries SELF_ONLY with caption
    privacies: list[str] = []

    class SandboxClient:
        def __init__(self, *args: Any, **kwargs: Any) -> None:
            pass

        def __enter__(self) -> "SandboxClient":
            return self

        def __exit__(self, *args: Any) -> None:
            pass

        def post(self, url: str, headers: dict[str, str], json: dict[str, Any]):
            if "creator_info/query" in url:
                return httpx.Response(200, json={"data": {"privacy_level_options": ["PUBLIC_TO_EVERYONE", "SELF_ONLY"]}, "error": {"code": "ok"}})
            priv = json["post_info"]["privacy_level"]
            privacies.append(priv)
            if priv == "PUBLIC_TO_EVERYONE":
                return httpx.Response(403, json={"error": {"code": "unaudited_client_can_only_post_to_private_accounts"}})
            return httpx.Response(
                200,
                json={"data": {"publish_id": "v_sb_1", "upload_url": "https://upload.tiktokapis.com/put/sb"}, "error": {"code": "ok"}},
            )

        def put(self, url: str, content: bytes, headers: dict[str, str]):
            return httpx.Response(201, text="OK")

    monkeypatch.setattr(httpx, "Client", SandboxClient)
    pub = TikTokApiDraftPublisher()
    ctx = PublishContext(
        post_id="p_sb",
        job_id="j_sb",
        channel_id="c_sb",
        channel_name="Sandbox",
        publish_mode="tiktok_api_draft",
        caption="Sandbox caption #test",
        video_url="https://b2.example/final.mp4",
        local_video_path=local_mp4,
        credentials={"access_token": "act.sb"},
    )
    res_sb = pub.publish(ctx)
    assert res_sb.status == "PUBLISHED"
    assert privacies == ["PUBLIC_TO_EVERYONE", "SELF_ONLY"]

    # Case 2: Token lacks video.publish -> falls back to Inbox Drafts
    class NoPublishScopeClient:
        def __init__(self, *args: Any, **kwargs: Any) -> None:
            pass

        def __enter__(self) -> "NoPublishScopeClient":
            return self

        def __exit__(self, *args: Any) -> None:
            pass

        def post(self, url: str, headers: dict[str, str], json: dict[str, Any]):
            if "creator_info/query" in url:
                return httpx.Response(403, json={"error": {"code": "scope_not_authorized"}})
            if "post/publish/video/init" in url:
                return httpx.Response(403, json={"error": {"code": "scope_not_authorized"}})
            assert "post/publish/inbox/video/init" in url
            return httpx.Response(
                200,
                json={"data": {"publish_id": "v_inbox_777", "upload_url": "https://upload.tiktokapis.com/put/draft"}, "error": {"code": "ok"}},
            )

        def put(self, url: str, content: bytes, headers: dict[str, str]):
            return httpx.Response(201, text="OK")

    monkeypatch.setattr(httpx, "Client", NoPublishScopeClient)
    res_draft = pub.publish(ctx)
    assert res_draft.status == "DRAFTED"
    assert res_draft.platform_post_id == "v_inbox_777"


def test_tiktok_zernio_3rd_party_publisher_and_accounts(monkeypatch: pytest.MonkeyPatch) -> None:
    captured: dict[str, Any] = {}

    class FakeZernioClient:
        def __init__(self, *args: Any, **kwargs: Any) -> None:
            pass

        def __enter__(self) -> "FakeZernioClient":
            return self

        def __exit__(self, *args: Any) -> None:
            pass

        def get(self, url: str, headers: dict[str, str]):
            assert headers["Authorization"] == "Bearer zn_test_key"
            return httpx.Response(
                200,
                json={
                    "accounts": [
                        {"_id": "acc_tt_1", "platform": "tiktok", "username": "my_tiktok"},
                        {"_id": "acc_ig_2", "platform": "instagram", "username": "my_ig"},
                    ]
                },
            )

        def post(self, url: str, headers: dict[str, str], json: dict[str, Any]):
            captured["url"] = url
            captured["headers"] = headers
            captured["json"] = json
            return httpx.Response(201, json={"post": {"_id": "zn_post_999"}})

    monkeypatch.setattr(httpx, "Client", FakeZernioClient)

    accounts = list_zernio_tiktok_accounts("zn_test_key")
    assert accounts == [{"id": "acc_tt_1", "username": "my_tiktok", "platform": "tiktok"}]

    pub = TikTokZernioPublisher()
    ctx = PublishContext(
        post_id="p_zn",
        job_id="j_zn",
        channel_id="c_zn",
        channel_name="TikTok Zernio",
        publish_mode="tiktok_zernio",
        caption="Viral video #xuhuong",
        video_url="https://b2.example/final.mp4",
        credentials={"api_key": "zn_test_key", "account_id": "acc_tt_1"},
    )
    res = pub.publish(ctx)
    assert res.status == "PUBLISHED"
    assert res.platform_post_id == "zn_post_999"
    assert captured["url"].endswith("/v2/posts")
    assert captured["json"]["content"] == "Viral video #xuhuong"
    assert captured["json"]["mediaItems"] == [{"type": "video", "url": "https://b2.example/final.mp4"}]
    assert captured["json"]["platforms"][0]["accountId"] == "acc_tt_1"
    assert captured["json"]["platforms"][0]["platformOptions"]["privacyLevel"] == "PUBLIC_TO_EVERYONE"
    assert captured["json"]["publishNow"] is True


def test_tiktok_web_helpers_proxy_and_cookies() -> None:
    proxy = parse_proxy_config("http://user1:pass2@isp.proxy.net:8080")
    assert proxy == {
        "server": "http://isp.proxy.net:8080",
        "username": "user1",
        "password": "pass2",
    }
    assert parse_proxy_config("") is None

    cookies = normalize_playwright_cookies(
        [{"name": "sessionid", "value": "abc", "sameSite": "no_restriction", "expirationDate": 1899999999}]
    )
    assert cookies[0]["name"] == "sessionid"
    assert cookies[0]["sameSite"] == "None"
    assert cookies[0]["domain"] == ".tiktok.com"


def test_scheduler_publish_retry_backoff_and_48h_cleanup(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    enc_key = generate_encryption_key()
    monkeypatch.setenv("ENCRYPTION_KEY", enc_key)
    from backend.core.config import Settings, get_settings

    get_settings.cache_clear()
    isolated_settings = Settings(_env_file=None)
    monkeypatch.setattr("backend.core.config.get_settings", lambda: isolated_settings)
    monkeypatch.setattr("backend.core.crypto.get_settings", lambda: isolated_settings)
    monkeypatch.setattr("backend.services.publisher.notifier.get_settings", lambda: isolated_settings)

    old_ts = (datetime.now(timezone.utc) - timedelta(hours=60)).isoformat()
    recent_ts = datetime.now(timezone.utc).isoformat()

    class FakeDB:
        def __init__(self) -> None:
            self.channels = {
                "c1": {
                    "id": "c1",
                    "name": "Channel One",
                    "credentials_encrypted": encrypt_json({"access_token": "tok"}, key=enc_key),
                    "proxy_url": None,
                }
            }
            self.jobs = {
                "j_due": {"id": "j_due", "final_video_r2_key": "jobs/j_due/final.mp4", "created_at": recent_ts},
                "j_old": {
                    "id": "j_old",
                    "raw_video_r2_key": "jobs/j_old/raw.mp4",
                    "final_video_r2_key": "jobs/j_old/final.mp4",
                    "created_at": old_ts,
                },
            }
            self.posts = {
                "p_ok": {
                    "id": "p_ok",
                    "job_id": "j_due",
                    "channel_id": "c1",
                    "publish_mode": "tiktok_api_draft",
                    "caption": "Hello TikTok",
                    "scheduled_at": old_ts,
                    "status": "PENDING",
                    "retry_count": 0,
                },
                "p_fail": {
                    "id": "p_fail",
                    "job_id": "j_due",
                    "channel_id": "c1",
                    "publish_mode": "tiktok_playwright",
                    "caption": "Will fail",
                    "scheduled_at": old_ts,
                    "status": "PENDING",
                    "retry_count": 2,  # Next failure is #3 -> permanent FAILED
                },
            }

        def get_due_scheduled_posts(self, now_iso: Optional[str] = None) -> list[dict[str, Any]]:
            return [p for p in self.posts.values() if p["status"] == "PENDING"]

        def list_scheduled_posts(self, status: Optional[str] = None, limit: int = 100) -> list[dict[str, Any]]:
            return [p for p in self.posts.values() if not status or p["status"] == status]

        def get_job(self, job_id: str) -> Optional[dict[str, Any]]:
            return self.jobs.get(job_id)

        def list_jobs(self, limit: int = 200) -> list[dict[str, Any]]:
            return list(self.jobs.values())

        def update_job(self, job_id: str, updates: dict[str, Any]) -> dict[str, Any]:
            self.jobs[job_id].update(updates)
            return self.jobs[job_id]

        def get_channel(self, channel_id: str) -> Optional[dict[str, Any]]:
            return self.channels.get(channel_id)

        def update_channel(self, channel_id: str, updates: dict[str, Any]) -> dict[str, Any]:
            self.channels[channel_id].update(updates)
            return self.channels[channel_id]

        def update_scheduled_post(self, post_id: str, updates: dict[str, Any]) -> dict[str, Any]:
            self.posts[post_id].update(updates)
            return self.posts[post_id]

    class FakeStorage:
        def __init__(self) -> None:
            self.deleted: list[str] = []
            self.uploaded: list[str] = []

        def get_presigned_url(self, key: str, expires_in: int = 3600) -> str:
            return f"https://b2.example/{key}"

        def download_file(self, key: str, dest: Path) -> Path:
            dest.write_bytes(b"mp4")
            return dest

        def upload_file(self, src: Path, key: str, content_type: Optional[str] = None) -> str:
            self.uploaded.append(key)
            return key

        def delete_object(self, key: str) -> None:
            self.deleted.append(key)

    class StubDraftPublisher(BasePublisher):
        mode = "tiktok_api_draft"

        def publish(self, ctx: PublishContext) -> PublishResult:
            return PublishResult(
                status="DRAFTED",
                platform_post_id="draft_1",
                updated_credentials={"access_token": "refreshed_tok"},
            )

    class StubFailingWebPublisher(BasePublisher):
        mode = "tiktok_playwright"

        def publish(self, ctx: PublishContext) -> PublishResult:
            ss = (ctx.work_dir or tmp_path) / "err.png"
            ss.write_bytes(b"PNG")
            raise PublishError("Captcha detected", screenshot_path=ss)

    alerts: list[str] = []

    class FakeNotifier(TelegramNotifier):
        def notify_drafted_tiktok(self, channel_name: str, caption: str) -> bool:
            alerts.append(f"DRAFT:{channel_name}")
            return True

        def notify_failed(self, channel_name: str, publish_mode: str, error_message: str, retry_count: int, will_retry: bool = False, **kwargs: Any) -> bool:
            alerts.append(f"FAIL:{channel_name}:retry={will_retry}:ss={kwargs.get('screenshot_url')}")
            return True

    db = FakeDB()
    storage = FakeStorage()
    summary = process_due_posts(
        db=db,  # type: ignore[arg-type]
        storage=storage,  # type: ignore[arg-type]
        notifier=FakeNotifier(bot_token="t", chat_id="1"),
        publishers={
            "tiktok_api_draft": StubDraftPublisher(),
            "tiktok_playwright": StubFailingWebPublisher(),
        },
        run_cleanup=True,
    )

    try:
        assert summary["drafted"] == 1
        assert summary["failed"] == 1
        assert summary["cleaned"] == 1
        assert db.posts["p_ok"]["status"] == "DRAFTED"
        assert db.posts["p_fail"]["status"] == "FAILED"
        assert db.posts["p_fail"]["error_screenshot_url"] == "https://b2.example/errors/p_fail/err.png"
        assert decrypt_json(db.channels["c1"]["credentials_encrypted"], key=enc_key)["access_token"] == "refreshed_tok"
        assert "jobs/j_old/raw.mp4" in storage.deleted
        assert "jobs/j_old/final.mp4" in storage.deleted
        assert any(a.startswith("DRAFT:Channel One") for a in alerts)
        assert any("FAIL:Channel One:retry=False" in a for a in alerts)
    finally:
        get_settings.cache_clear()
