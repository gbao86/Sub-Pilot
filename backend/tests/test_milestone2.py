"""Unit & API integration tests for Milestone 2 (Crypto, R2 Storage, FastAPI routes, Isolation)."""

from pathlib import Path
from typing import Any, Optional
import uuid

from fastapi.testclient import TestClient
import pytest

from backend.api.dispatcher import set_job_dispatcher
from backend.api.main import app
from backend.core.crypto import CryptoError, decrypt_json, encrypt_json, generate_encryption_key
from backend.core.database import get_db
from backend.core.storage import R2Storage


class InMemoryDatabase:
    """In-memory fake of backend.core.database.Database for FastAPI TestClient."""

    def __init__(self) -> None:
        self.users: dict[str, dict[str, Any]] = {}
        self.channels: dict[str, dict[str, Any]] = {}
        self.jobs: dict[str, dict[str, Any]] = {}
        self.schedules: dict[str, dict[str, Any]] = {}
        self.payment_orders: dict[str, dict[str, Any]] = {}
        self.providers: dict[str, dict[str, Any]] = {
            "p1": {"id": "p1", "name": "zsangtao", "priority": 1, "is_active": True, "cooldown_seconds": 6},
            "p2": {"id": "p2", "name": "tikwm", "priority": 2, "is_active": True, "cooldown_seconds": 1},
            "p3": {"id": "p3", "name": "savetik", "priority": 3, "is_active": True, "cooldown_seconds": 2},
        }

    def get_user_by_email(self, email: str) -> Optional[dict[str, Any]]:
        target = email.strip().lower()
        return next((u for u in self.users.values() if u["email"] == target), None)

    def get_user_by_id(self, user_id: str) -> Optional[dict[str, Any]]:
        return self.users.get(user_id)

    def count_users(self) -> int:
        return len(self.users)

    def list_users(self, limit: int = 200) -> list[dict[str, Any]]:
        return [
            {
                "id": u["id"],
                "email": u["email"],
                "display_name": u.get("display_name", ""),
                "role": u.get("role", "user"),
                "created_at": u.get("created_at"),
            }
            for u in list(self.users.values())[:limit]
        ]

    def create_user(self, data: dict[str, Any]) -> dict[str, Any]:
        uid = str(uuid.uuid4())
        row = {"id": uid, **data}
        self.users[uid] = row
        return row

    def update_user(self, user_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        if user_id not in self.users:
            return None
        self.users[user_id].update(updates)
        return self.users[user_id]

    def delete_user(self, user_id: str) -> bool:
        return self.users.pop(user_id, None) is not None

    def count_user_jobs_since(self, user_id: str, since_iso: str) -> int:
        return sum(1 for j in self.jobs.values() if j.get("user_id") == user_id)

    def claim_legacy_records(self, user_id: str) -> None:
        for store in (self.channels, self.jobs, self.schedules):
            for row in store.values():
                if row.get("user_id") is None:
                    row["user_id"] = user_id

    def create_payment_order(self, data: dict[str, Any]) -> dict[str, Any]:
        oid = str(uuid.uuid4())
        row = {"id": oid, **data}
        self.payment_orders[oid] = row
        return row

    def get_payment_order_by_code(self, order_code: str) -> Optional[dict[str, Any]]:
        target = order_code.strip().upper()
        return next((o for o in self.payment_orders.values() if o.get("order_code") == target), None)

    def get_payment_order_by_id(self, order_id: str) -> Optional[dict[str, Any]]:
        return self.payment_orders.get(order_id)

    def get_payment_order_by_bank_tx(self, bank_tx_id: str) -> Optional[dict[str, Any]]:
        return next((o for o in self.payment_orders.values() if str(o.get("bank_tx_id") or "") == bank_tx_id), None)

    def update_payment_order(self, order_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        if order_id not in self.payment_orders:
            return None
        self.payment_orders[order_id].update(updates)
        return self.payment_orders[order_id]

    def delete_payment_order(self, order_id: str) -> bool:
        return self.payment_orders.pop(order_id, None) is not None

    def list_payment_orders(self, limit: int = 100) -> list[dict[str, Any]]:
        return list(self.payment_orders.values())[:limit]

    def list_channels(
        self, active_only: bool = False, user_id: Optional[str] = None
    ) -> list[dict[str, Any]]:
        rows = list(self.channels.values())
        if active_only:
            rows = [r for r in rows if r.get("is_active")]
        if user_id is not None:
            rows = [r for r in rows if r.get("user_id") == user_id]
        return rows

    def get_channel(self, channel_id: str) -> Optional[dict[str, Any]]:
        return self.channels.get(channel_id)

    def create_channel(self, data: dict[str, Any]) -> dict[str, Any]:
        cid = str(uuid.uuid4())
        row = {"id": cid, **data}
        self.channels[cid] = row
        return row

    def update_channel(self, channel_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        if channel_id not in self.channels:
            return None
        self.channels[channel_id].update(updates)
        return self.channels[channel_id]

    def delete_channel(self, channel_id: str) -> bool:
        return self.channels.pop(channel_id, None) is not None

    def list_providers(self) -> list[dict[str, Any]]:
        return sorted(self.providers.values(), key=lambda p: p["priority"])

    def update_provider(self, provider_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        if provider_id not in self.providers:
            return None
        self.providers[provider_id].update(updates)
        return self.providers[provider_id]

    def list_jobs(
        self,
        status: Optional[str] = None,
        limit: int = 50,
        user_id: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        rows = list(self.jobs.values())
        if status:
            rows = [r for r in rows if r.get("status") == status]
        if user_id is not None:
            rows = [r for r in rows if r.get("user_id") == user_id]
        return rows[:limit]

    def get_job(self, job_id: str) -> Optional[dict[str, Any]]:
        return self.jobs.get(job_id)

    def create_job(self, data: dict[str, Any]) -> dict[str, Any]:
        jid = str(uuid.uuid4())
        row = {"id": jid, **data}
        self.jobs[jid] = row
        return row

    def update_job(self, job_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        if job_id not in self.jobs:
            return None
        self.jobs[job_id].update(updates)
        return self.jobs[job_id]

    def delete_job(self, job_id: str) -> bool:
        return self.jobs.pop(job_id, None) is not None

    def list_scheduled_posts(
        self,
        status: Optional[str] = None,
        limit: int = 100,
        user_id: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        rows = list(self.schedules.values())
        if status:
            rows = [r for r in rows if r.get("status") == status]
        if user_id is not None:
            rows = [r for r in rows if r.get("user_id") == user_id]
        return rows[:limit]

    def get_scheduled_post(self, post_id: str) -> Optional[dict[str, Any]]:
        return self.schedules.get(post_id)

    def create_scheduled_post(self, data: dict[str, Any]) -> dict[str, Any]:
        pid = str(uuid.uuid4())
        row = {"id": pid, **data}
        self.schedules[pid] = row
        return row

    def update_scheduled_post(self, post_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        if post_id not in self.schedules:
            return None
        self.schedules[post_id].update(updates)
        return self.schedules[post_id]

    def delete_scheduled_post(self, post_id: str) -> bool:
        return self.schedules.pop(post_id, None) is not None


def test_modal_isolation_includes_api_layer() -> None:
    """Only backend/entrypoints/modal_app.py may import modal."""
    backend_root = Path(__file__).resolve().parent.parent
    for folder in (backend_root / "core", backend_root / "services", backend_root / "api"):
        for py_file in folder.rglob("*.py"):
            content = py_file.read_text(encoding="utf-8")
            assert "import modal" not in content, f"Forbidden modal import in {py_file}"
            assert "from modal" not in content, f"Forbidden modal import in {py_file}"


def test_crypto_aes256_roundtrip_and_tamper_detection() -> None:
    key = generate_encryption_key()
    secret_payload = {"access_token": "tok_123", "cookies": [{"name": "sessionid", "value": "abc"}]}
    token = encrypt_json(secret_payload, key=key)
    assert token.startswith("v1:")
    assert "tok_123" not in token
    assert decrypt_json(token, key=key) == secret_payload

    # Wrong key fails decryption
    other_key = generate_encryption_key()
    with pytest.raises(CryptoError):
        decrypt_json(token, key=other_key)


def test_r2_storage_operations(tmp_path: Path) -> None:
    calls: list[tuple[Any, ...]] = []

    class FakeS3Client:
        def upload_file(self, filename: str, bucket: str, key: str, ExtraArgs=None) -> None:
            calls.append(("upload", bucket, key, ExtraArgs))

        def download_file(self, bucket: str, key: str, filename: str) -> None:
            Path(filename).write_bytes(b"video-bytes")
            calls.append(("download", bucket, key))

        def generate_presigned_url(self, op: str, Params: dict[str, Any], ExpiresIn: int) -> str:
            return f"https://signed.r2.dev/{Params['Bucket']}/{Params['Key']}?exp={ExpiresIn}"

        def delete_object(self, Bucket: str, Key: str) -> None:
            calls.append(("delete", Bucket, Key))

    local_mp4 = tmp_path / "sample.mp4"
    local_mp4.write_bytes(b"mp4-content")

    storage = R2Storage(bucket_name="test-bucket", public_base_url="", client=FakeS3Client())
    assert storage.upload_file(local_mp4, "jobs/1/raw.mp4") == "jobs/1/raw.mp4"
    assert "signed.r2.dev/test-bucket/jobs/1/raw.mp4" in storage.get_presigned_url("jobs/1/raw.mp4")

    downloaded = storage.download_file("jobs/1/raw.mp4", tmp_path / "out.mp4")
    assert downloaded.read_bytes() == b"video-bytes"
    storage.delete_object("jobs/1/raw.mp4")
    assert any(c[0] == "delete" for c in calls)


def test_fastapi_milestone2_end_to_end_routes(monkeypatch: pytest.MonkeyPatch) -> None:
    fake_db = InMemoryDatabase()
    dispatched: list[tuple[str, str]] = []

    monkeypatch.setenv("ENCRYPTION_KEY", generate_encryption_key())
    from backend.core.config import Settings, get_settings

    get_settings.cache_clear()
    isolated_settings = Settings(_env_file=None)
    monkeypatch.setattr("backend.core.config.get_settings", lambda: isolated_settings)
    monkeypatch.setattr("backend.core.crypto.get_settings", lambda: isolated_settings)
    monkeypatch.setattr("backend.core.auth.get_settings", lambda: isolated_settings)
    monkeypatch.setattr("backend.core.storage.get_settings", lambda: isolated_settings)
    monkeypatch.setattr("backend.api.routes.auth.get_settings", lambda: isolated_settings)
    monkeypatch.setattr("backend.api.routes.jobs.get_settings", lambda: isolated_settings)
    app.dependency_overrides[get_db] = lambda: fake_db
    set_job_dispatcher(lambda job_id, stage: dispatched.append((job_id, stage)))

    try:
        client = TestClient(app)

        # 1. Health is public; protected routes require JWT auth
        assert client.get("/health").json() == {"status": "ok"}
        assert client.get("/api/jobs").status_code == 401
        assert client.get("/api/channels").status_code == 401
        assert client.get("/api/schedule").status_code == 401

        # 1b. Register first user (admin) & login
        reg1 = client.post(
            "/api/auth/register",
            json={"email": "owner@example.com", "password": "password123", "display_name": "Owner"},
        )
        assert reg1.status_code == 201
        assert reg1.json()["user"]["role"] == "admin"
        h1 = {"Authorization": f"Bearer {reg1.json()['access_token']}"}
        assert client.get("/api/auth/me", headers=h1).json()["email"] == "owner@example.com"

        # 2. Create channel with encrypted cookies -> response never leaks credentials_encrypted
        ch_resp = client.post(
            "/api/channels",
            headers=h1,
            json={
                "name": "My TikTok EN",
                "platform": "tiktok",
                "publish_mode": "tiktok_api_draft",
                "target_language": "en",
                "credentials": [{"name": "sessionid", "value": "secret-cookie"}],
            },
        )
        assert ch_resp.status_code == 201
        ch = ch_resp.json()
        assert ch["has_credentials"] is True
        assert "credentials_encrypted" not in ch

        # Test cookies validation
        test_ck = client.post(f"/api/channels/{ch['id']}/test-cookies", headers=h1)
        assert test_ck.status_code == 200
        assert test_ck.json()["valid"] is True

        # 3. Create job -> sanitizes URL, inherits channel target_language='en', dispatches ingest_and_translate
        job_resp = client.post(
            "/api/jobs",
            headers=h1,
            json={
                "source_url": "复制打开抖音 https://v.douyin.com/xyz123/ 看看作品",
                "channel_id": ch["id"],
            },
        )
        assert job_resp.status_code == 201
        job = job_resp.json()
        assert job["source_url"] == "https://v.douyin.com/xyz123/"
        assert job["target_language"] == "en"
        assert dispatched[-1] == (job["id"], "ingest_and_translate")

        # 4. Approve job -> saves edits and dispatches render_final
        approve_resp = client.post(
            f"/api/jobs/{job['id']}/approve",
            headers=h1,
            json={
                "selected_caption": "Must watch! #fyp",
                "hardsub_mode": "blur",
                "vi_segments_json": [{"id": 1, "start": 0.0, "end": 2.0, "text": "Hello world"}],
            },
        )
        assert approve_resp.status_code == 200
        assert approve_resp.json()["hardsub_mode"] == "blur"
        assert dispatched[-1] == (job["id"], "render_final")

        # 5. Schedule post & 1-click mode override
        sched_resp = client.post(
            "/api/schedule",
            headers=h1,
            json={
                "job_id": job["id"],
                "channel_id": ch["id"],
                "caption": "Must watch! #fyp",
                "scheduled_at": "2026-12-26T12:00:00Z",
            },
        )
        assert sched_resp.status_code == 201
        sched = sched_resp.json()
        assert sched["publish_mode"] == "tiktok_api_draft"

        switch_resp = client.patch(
            f"/api/schedule/{sched['id']}",
            headers=h1,
            json={"publish_mode": "tiktok_playwright"},
        )
        assert switch_resp.status_code == 200
        assert switch_resp.json()["publish_mode"] == "tiktok_playwright"

        # 6. Providers reorder (admin allowed)
        reorder_resp = client.put(
            "/api/providers/reorder",
            headers=h1,
            json={"items": [{"id": "p2", "priority": 1}, {"id": "p1", "priority": 2}]},
        )
        assert reorder_resp.status_code == 200
        assert reorder_resp.json()[0]["name"] == "tikwm"

        # 7. Commercial SaaS: public registration is locked after admin exists
        pub_cfg = client.get("/api/auth/public-config")
        assert pub_cfg.status_code == 200
        assert pub_cfg.json()["allow_public_registration"] is False
        assert pub_cfg.json()["zalo_phone"] == "0868092445"

        blocked_reg = client.post(
            "/api/auth/register",
            json={"email": "hacker@example.com", "password": "password456", "display_name": "Hacker"},
        )
        assert blocked_reg.status_code == 403

        # Admin issues Customer account (User 2) with quota=1 video/month
        adm_create = client.post(
            "/api/admin/users",
            headers=h1,
            json={
                "email": "guest@example.com",
                "display_name": "Guest",
                "plan": "trial_1d",
                "duration_days": 1,
                "monthly_job_limit": 1,
            },
        )
        assert adm_create.status_code == 201
        u2_id = adm_create.json()["user"]["id"]
        u2_pw = adm_create.json()["plain_password"]
        assert len(u2_pw) >= 6

        login2 = client.post("/api/auth/login", json={"email": "guest@example.com", "password": u2_pw})
        assert login2.status_code == 200
        assert login2.json()["user"]["role"] == "user"
        h2 = {"Authorization": f"Bearer {login2.json()['access_token']}"}

        # Non-admin blocked from /api/admin/users and /api/providers
        assert client.get("/api/admin/users", headers=h2).status_code == 403
        assert client.get("/api/providers", headers=h2).status_code == 403
        assert client.get("/api/providers", headers=h1).status_code == 200

        # Fail-closed default plan when DB plan is missing/null
        from backend.core.auth import sanitize_user

        assert sanitize_user({"id": "u", "email": "x@y.com", "role": "user", "plan": None})["plan"] == "trial_1d"

        # Strict isolation: User 2 cannot see or touch User 1's data
        assert client.get("/api/jobs", headers=h2).json() == []
        assert client.get("/api/channels", headers=h2).json() == []
        assert client.get("/api/schedule", headers=h2).json() == []
        assert client.get(f"/api/jobs/{job['id']}", headers=h2).status_code == 404
        assert client.delete(f"/api/channels/{ch['id']}", headers=h2).status_code == 404
        assert client.put(
            "/api/providers/reorder",
            headers=h2,
            json={"items": [{"id": "p1", "priority": 1}]},
        ).status_code == 403

        # Monthly quota enforcement: User 2 can create 1 job; 2nd is rejected with 403
        u2_job1 = client.post(
            "/api/jobs",
            headers=h2,
            json={"source_url": "https://v.douyin.com/guest1/"},
        )
        assert u2_job1.status_code == 201
        u2_job2 = client.post(
            "/api/jobs",
            headers=h2,
            json={"source_url": "https://v.douyin.com/guest2/"},
        )
        assert u2_job2.status_code == 403

        # User 2 changes own password
        assert (
            client.post(
                "/api/auth/change-password",
                headers=h2,
                json={"current_password": u2_pw, "new_password": "newpassword123"},
            ).status_code
            == 200
        )

        # Lock account -> login & API immediately return 403
        assert client.patch(f"/api/admin/users/{u2_id}", headers=h1, json={"is_active": False}).status_code == 200
        assert client.get("/api/jobs", headers=h2).status_code == 403
        assert (
            client.post("/api/auth/login", json={"email": "guest@example.com", "password": "newpassword123"}).status_code
            == 403
        )

        # Extend +30 days automatically re-enables account; expired date blocks access
        assert (
            client.patch(
                f"/api/admin/users/{u2_id}",
                headers=h1,
                json={"expires_at": "2020-01-01T00:00:00+00:00", "is_active": True},
            ).status_code
            == 200
        )
        assert client.get("/api/jobs", headers=h2).status_code == 403
        assert client.patch(f"/api/admin/users/{u2_id}", headers=h1, json={"extend_days": 30}).status_code == 200
        assert client.get("/api/jobs", headers=h2).status_code == 200

        # 8. Analytics: locked for plans < 1 month (trial_1d, weekly_7d); unlocked for monthly_30d, studio_90d, and admin
        me_u1 = client.get("/api/analytics/me", headers=h1)
        assert me_u1.status_code == 200
        assert me_u1.json()["summary"]["total_jobs"] == 1
        assert me_u1.json()["summary"]["total_channels"] == 1

        # User 2 is on trial_1d -> 403
        assert client.get("/api/analytics/me", headers=h2).status_code == 403

        # User 2 switched to weekly_7d -> still 403
        assert client.patch(f"/api/admin/users/{u2_id}", headers=h1, json={"plan": "weekly_7d"}).status_code == 200
        assert client.get("/api/analytics/me", headers=h2).status_code == 403

        # User 2 upgraded to monthly_30d -> 200
        assert client.patch(f"/api/admin/users/{u2_id}", headers=h1, json={"plan": "monthly_30d"}).status_code == 200
        me_u2 = client.get("/api/analytics/me", headers=h2)
        assert me_u2.status_code == 200
        assert me_u2.json()["summary"]["total_jobs"] == 1
        assert me_u2.json()["summary"]["total_channels"] == 0

        # User 2 upgraded to studio_90d -> 200
        assert client.patch(f"/api/admin/users/{u2_id}", headers=h1, json={"plan": "studio_90d"}).status_code == 200
        assert client.get("/api/analytics/me", headers=h2).status_code == 200

        assert client.get("/api/analytics/admin", headers=h2).status_code == 403
        admin_stats = client.get("/api/analytics/admin", headers=h1)
        assert admin_stats.status_code == 200
        assert admin_stats.json()["overview"]["total_users"] == 2
        assert admin_stats.json()["overview"]["total_jobs"] == 2

        # 9. AI TTS voices catalog (Edge + VieNeu-TTS + Studio FX), preview sample & full-track job preview
        voices_resp = client.get("/api/tts/voices?lang=vi")
        assert voices_resp.status_code == 200
        voices_data = voices_resp.json()
        assert len(voices_data["voices"]) >= 12
        assert any(v.get("engine") == "edge" for v in voices_data["voices"])
        assert any(v.get("engine") == "vieneu" for v in voices_data["voices"])
        assert len(voices_data["presets"]) >= 4
        assert len(voices_data["fx_presets"]) >= 6

        vo_prev_resp = client.post(
            f"/api/jobs/{job['id']}/voiceover-preview",
            headers=h1,
            json={
                "vi_segments_json": [{"id": 1, "start": 0.0, "end": 2.0, "text": "Xin chào"}],
                "subtitle_style": {"voiceover": {"enabled": True, "engine": "vieneu", "voice": "vieneu:Binh", "rate_pct": 0, "pitch_hz": 0, "original_volume": 18}},
            },
        )
        assert vo_prev_resp.status_code == 200
        assert vo_prev_resp.json()["subtitle_style"]["voiceover_preview_status"] == "GENERATING"
        assert dispatched[-1] == (job["id"], "preview_voiceover")

        vo_sample_resp = client.post(
            f"/api/jobs/{job['id']}/voiceover-preview",
            headers=h1,
            json={
                "vi_segments_json": [
                    {"id": 1, "start": 0.0, "end": 2.0, "text": "Câu một"},
                    {"id": 2, "start": 2.0, "end": 4.0, "text": "Câu hai nghe thử"},
                ],
                "subtitle_style": {
                    "voiceover": {"enabled": True, "engine": "vieneu", "voice": "vieneu:Trúc Ly", "rate_pct": 0, "pitch_hz": 0, "original_volume": 18},
                    "voiceover_preview_status": "STALE_CLIENT_VALUE",
                },
                "mode": "single_cue",
                "sample_text": "Câu hai nghe thử",
            },
        )
        assert vo_sample_resp.status_code == 200
        smp_style = vo_sample_resp.json()["subtitle_style"]
        assert smp_style["voiceover_sample_status"] == "GENERATING"
        assert smp_style["voiceover_sample_text"] == "Câu hai nghe thử"
        assert smp_style["voiceover_preview_request_mode"] == "single_cue"
        # Existing full-track status preserved (not clobbered by stale client payload)
        assert smp_style["voiceover_preview_status"] == "GENERATING"
        assert dispatched[-1] == (job["id"], "preview_voiceover")

        assert (
            client.post(
                "/api/tts/preview",
                json={"text": "Xin chào", "voice": "vi-VN-NamMinhNeural"},
            ).status_code
            == 401
        )
        monkeypatch.setattr(
            "backend.api.routes.tts.synthesize_text_mp3_bytes",
            lambda **kwargs: b"ID3-fake-mp3-bytes",
        )
        preview_resp = client.post(
            "/api/tts/preview",
            headers=h1,
            json={"text": "Xin chào", "voice": "vi-VN-NamMinhNeural", "rate_pct": 0, "pitch_hz": -6},
        )
        assert preview_resp.status_code == 200
        assert preview_resp.headers["content-type"].startswith("audio/mpeg")
        assert preview_resp.content == b"ID3-fake-mp3-bytes"
    finally:
        app.dependency_overrides.clear()
        set_job_dispatcher(None)
        get_settings.cache_clear()


def test_env_secret_encryption_and_settings_auto_decrypt(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from backend.core.config import Settings
    from backend.core.crypto import decrypt_secret, encrypt_secret, is_encrypted_secret
    from backend.scripts.env_crypto import decrypt_env_file, encrypt_env_file, env_status

    key = generate_encryption_key()
    enc = encrypt_secret("gsk_super_secret", key=key)
    assert is_encrypted_secret(enc)
    assert "gsk_super_secret" not in enc
    assert decrypt_secret(enc, key=key) == "gsk_super_secret"
    assert decrypt_secret("plain_value", key=key) == "plain_value"

    # Settings transparently decrypts enc:v1: fields
    monkeypatch.setenv("ENCRYPTION_KEY", key)
    monkeypatch.setenv("GROQ_API_KEY", enc)
    monkeypatch.setenv("GEMINI_API_KEY", encrypt_secret("AQ.secret_gemini", key=key))
    s = Settings(_env_file=None)
    assert s.groq_api_key == "gsk_super_secret"
    assert s.gemini_api_key == "AQ.secret_gemini"

    # CLI file encrypt/decrypt preserves comments and is idempotent
    monkeypatch.delenv("ENCRYPTION_KEY", raising=False)
    env_file = tmp_path / ".env"
    env_file.write_text(
        "# Comment\nENCRYPTION_KEY=\nGROQ_API_KEY=gsk_abc\nGEMINI_API_KEY=\n",
        encoding="utf-8",
    )
    count, generated = encrypt_env_file(env_file)
    assert generated is True
    assert count == 1
    st = env_status(env_file)
    assert st["GROQ_API_KEY"] == "ENCRYPTED (enc:v1)"
    assert st["GEMINI_API_KEY"] == "EMPTY"

    # Idempotent second run encrypts 0 new keys
    count2, generated2 = encrypt_env_file(env_file)
    assert generated2 is False
    assert count2 == 0

    # Round-trip decrypt restores original plaintext
    dec_count = decrypt_env_file(env_file)
    assert dec_count == 1
    assert "GROQ_API_KEY=gsk_abc" in env_file.read_text(encoding="utf-8")


def test_sepay_auto_checkout_new_user_and_renewal(monkeypatch: pytest.MonkeyPatch) -> None:
    import backend.api.routes.auth as auth_route
    import backend.api.routes.payments as pay_route
    from backend.core.config import Settings

    fake_db = InMemoryDatabase()
    fake_settings = Settings(
        _env_file=None,
        SEPAY_WEBHOOK_SECRET="sepay-test-secret-123",
        VIETQR_BANK_ID="VCB",
        VIETQR_ACCOUNT_NO="1020591535",
        VIETQR_ACCOUNT_NAME="TRINH GIA BAO",
        SMTP_USER="tiktokthu10@gmail.com",
        SMTP_PASSWORD="app-password",
    )
    sent_emails: list[dict[str, Any]] = []

    def fake_send_email(**kwargs: Any) -> tuple[bool, Optional[str]]:
        sent_emails.append(kwargs)
        return True, None

    monkeypatch.setattr(pay_route, "get_settings", lambda: fake_settings)
    monkeypatch.setattr(auth_route, "get_settings", lambda: fake_settings)
    monkeypatch.setattr(pay_route, "send_account_credentials_email", fake_send_email)
    monkeypatch.setattr(pay_route, "_notify_admin_telegram", lambda msg: None)
    app.dependency_overrides[get_db] = lambda: fake_db

    try:
        client = TestClient(app)

        # 1. Public order creation
        r_order = client.post(
            "/api/payments/orders",
            json={"email": "buyer@example.com", "plan_id": "monthly_30d", "display_name": "Minh Anh"},
        )
        assert r_order.status_code == 201, r_order.text
        order = r_order.json()
        code = order["order_code"]
        assert code.startswith("SP") and len(code) == 8
        assert order["amount_vnd"] == 49000
        assert "img.vietqr.io/image/VCB-1020591535" in order["qr_url"]
        assert order["auto_verify_enabled"] is True

        # 2. Public polling never leaks passwords
        r_poll = client.get(f"/api/payments/orders/{code}")
        assert r_poll.status_code == 200
        assert r_poll.json()["status"] == "PENDING"
        assert "password" not in str(r_poll.json()).lower()

        # 3. Webhook rejects invalid API key
        r_bad = client.post(
            "/api/payments/sepay-webhook",
            headers={"Authorization": "Apikey wrong-secret"},
            json={"id": 1001, "transferType": "in", "transferAmount": 49000, "content": f"CK {code}"},
        )
        assert r_bad.status_code == 401

        # 4. Valid SePay webhook provisions new user & sends credentials email
        r_wh = client.post(
            "/api/payments/sepay-webhook",
            headers={"Authorization": "Apikey sepay-test-secret-123"},
            json={
                "id": 1001,
                "transferType": "in",
                "transferAmount": 49000,
                "content": f"MBVCB.123456 {code} thanh toan",
            },
        )
        assert r_wh.status_code == 200, r_wh.text
        assert r_wh.json()["success"] is True
        assert r_wh.json()["is_renewal"] is False
        assert r_wh.json()["email_sent"] is True
        assert len(sent_emails) == 1
        emailed_pw = sent_emails[0]["plain_password"]
        assert emailed_pw and len(emailed_pw) == 10

        # 5. Duplicate webhook is idempotent
        r_dup = client.post(
            "/api/payments/sepay-webhook",
            headers={"Authorization": "Apikey sepay-test-secret-123"},
            json={"id": 1001, "transferType": "in", "transferAmount": 49000, "content": code},
        )
        assert r_dup.status_code == 200
        assert r_dup.json().get("ignored") == "duplicate_tx"
        assert len(sent_emails) == 1

        # 6. Buyer can immediately log in with the auto-generated emailed password
        r_login = client.post(
            "/api/auth/login",
            json={"email": "buyer@example.com", "password": emailed_pw},
        )
        assert r_login.status_code == 200, r_login.text
        assert r_login.json()["user"]["plan"] == "monthly_30d"

        # 7. Second order triggers automatic renewal (keeps existing password)
        r_order2 = client.post(
            "/api/payments/orders",
            json={"email": "buyer@example.com", "plan_id": "weekly_7d"},
        )
        code2 = r_order2.json()["order_code"]
        assert r_order2.json()["is_renewal"] is True

        r_wh2 = client.post(
            "/api/payments/sepay-webhook",
            headers={"Authorization": "Apikey sepay-test-secret-123"},
            json={"id": 1002, "transferType": "in", "transferAmount": 15000, "content": code2},
        )
        assert r_wh2.status_code == 200
        assert r_wh2.json()["is_renewal"] is True
        assert sent_emails[1]["plain_password"] is None
        assert sent_emails[1]["is_renewal"] is True

        # Active monthly_30d buyer renewing with shorter weekly_7d keeps higher plan rank
        renewed_user = fake_db.get_user_by_email("buyer@example.com")
        assert renewed_user is not None
        assert renewed_user["plan"] == "monthly_30d"

        # Status endpoint now shows PAID + email_sent
        r_final = client.get(f"/api/payments/orders/{code2}")
        assert r_final.json()["status"] == "PAID"
        assert r_final.json()["email_sent"] is True
    finally:
        app.dependency_overrides.clear()


def test_admin_manual_approve_order_and_email(monkeypatch: pytest.MonkeyPatch) -> None:
    import backend.api.routes.auth as auth_route
    import backend.api.routes.payments as pay_route
    from backend.core.auth import hash_password
    from backend.core.config import Settings

    fake_db = InMemoryDatabase()
    fake_settings = Settings(
        _env_file=None,
        SEPAY_WEBHOOK_SECRET=None,
        VIETQR_BANK_ID="VCB",
        VIETQR_ACCOUNT_NO="1020591535",
        VIETQR_ACCOUNT_NAME="TRINH GIA BAO",
        SMTP_USER="tiktokthu10@gmail.com",
        SMTP_PASSWORD="app-password",
    )
    sent_emails: list[dict[str, Any]] = []

    def fake_send_email(**kwargs: Any) -> tuple[bool, Optional[str]]:
        sent_emails.append(kwargs)
        return True, None

    fake_db.create_user(
        {
            "email": "admin@test.com",
            "display_name": "Admin",
            "password_hash": hash_password("Admin1234"),
            "role": "admin",
            "is_active": True,
            "plan": "admin",
            "monthly_job_limit": 0,
        }
    )

    monkeypatch.setattr(pay_route, "get_settings", lambda: fake_settings)
    monkeypatch.setattr(auth_route, "get_settings", lambda: fake_settings)
    monkeypatch.setattr(pay_route, "send_account_credentials_email", fake_send_email)
    monkeypatch.setattr(pay_route, "_notify_admin_telegram", lambda msg: None)
    app.dependency_overrides[get_db] = lambda: fake_db

    try:
        client = TestClient(app)

        # Admin login
        tok = client.post("/api/auth/login", json={"email": "admin@test.com", "password": "Admin1234"}).json()["access_token"]
        headers = {"Authorization": f"Bearer {tok}"}

        # 1. Buyer creates order while SePay is dormant (auto_verify_enabled is False)
        r_order = client.post(
            "/api/payments/orders",
            json={"email": "vcb@buyer.com", "plan_id": "weekly_7d", "display_name": "Bao Test"},
        )
        assert r_order.status_code == 201
        order = r_order.json()
        assert order["auto_verify_enabled"] is False
        order_id = order["id"]

        # 2. Admin approves order with 1 click -> creates user & emails generated password
        r_approve = client.post(f"/api/payments/admin/orders/{order_id}/approve", headers=headers)
        assert r_approve.status_code == 200, r_approve.text
        res = r_approve.json()
        assert res["order"]["status"] == "PAID"
        assert res["email_sent"] is True
        assert res["plain_password"] and len(res["plain_password"]) == 10
        assert len(sent_emails) == 1

        # 3. Double approve is rejected (409)
        r_dup = client.post(f"/api/payments/admin/orders/{order_id}/approve", headers=headers)
        assert r_dup.status_code == 409

        # 4. Buyer can immediately log in with emailed password
        r_buyer_login = client.post(
            "/api/auth/login",
            json={"email": "vcb@buyer.com", "password": res["plain_password"]},
        )
        assert r_buyer_login.status_code == 200
        assert r_buyer_login.json()["user"]["plan"] == "weekly_7d"

        # 5. Unpaid spam order can be deleted (204)
        r_spam = client.post("/api/payments/orders", json={"email": "spam@test.com", "plan_id": "trial_1d"})
        spam_id = r_spam.json()["id"]
        assert client.delete(f"/api/payments/admin/orders/{spam_id}", headers=headers).status_code == 204
    finally:
        app.dependency_overrides.clear()


def test_github_actions_dispatcher(monkeypatch: pytest.MonkeyPatch) -> None:
    import backend.entrypoints.github_actions as gha
    from backend.core.config import Settings

    fake_db = InMemoryDatabase()
    fake_settings = Settings(
        _env_file=None,
        GITHUB_ACTIONS_TOKEN="ghp_test_token",
        GITHUB_ACTIONS_REPO="gbao86/Sub-Pilot",
        GITHUB_ACTIONS_REF="main",
        GITHUB_ACTIONS_WORKFLOW="worker.yml",
    )
    calls: list[dict[str, Any]] = []

    class FakeResponse:
        def __init__(self, status_code: int, text: str = "") -> None:
            self.status_code = status_code
            self.text = text

    def fake_post(url: str, headers: dict[str, str], json: dict[str, Any], timeout: float) -> FakeResponse:
        calls.append({"url": url, "headers": headers, "json": json, "timeout": timeout})
        return FakeResponse(204)

    monkeypatch.setattr(gha, "get_settings", lambda: fake_settings)
    monkeypatch.setattr(gha, "get_db", lambda: fake_db)
    monkeypatch.setattr(gha.httpx, "post", fake_post)

    # 1. Job dispatch posts expected workflow_dispatch payload
    job = fake_db.create_job({"source_url": "https://v.douyin.com/abc/", "status": "QUEUED"})
    gha.dispatch_job_to_github_actions(job["id"], "ingest_and_translate")
    assert len(calls) == 1
    assert calls[0]["url"] == "https://api.github.com/repos/gbao86/Sub-Pilot/actions/workflows/worker.yml/dispatches"
    assert calls[0]["headers"]["Authorization"] == "Bearer ghp_test_token"
    assert calls[0]["json"] == {
        "ref": "main",
        "inputs": {"action": "job", "job_id": job["id"], "stage": "ingest_and_translate"},
    }

    # 2. Scheduler dispatch posts action=scheduler
    gha.dispatch_scheduler_to_github_actions()
    assert len(calls) == 2
    assert calls[1]["json"] == {
        "ref": "main",
        "inputs": {"action": "scheduler", "job_id": "", "stage": "ingest_and_translate"},
    }

    # 3. 401/403 from GitHub marks job FAILED and raises RuntimeError
    def fake_post_403(url: str, headers: dict[str, str], json: dict[str, Any], timeout: float) -> FakeResponse:
        return FakeResponse(403, "Resource not accessible by personal access token")

    monkeypatch.setattr(gha.httpx, "post", fake_post_403)
    with pytest.raises(RuntimeError, match="tạm gián đoạn"):
        gha.dispatch_job_to_github_actions(job["id"], "render_final")
    updated_job = fake_db.get_job(job["id"])
    assert updated_job is not None
    assert updated_job["status"] == "FAILED"
    err_text = updated_job.get("error_message") or ""
    assert "GitHub" not in err_text
    assert "403" not in err_text

    # 4. Auto-registration returns True when configured and False when missing
    assert gha.register_github_actions_dispatcher_if_configured() is True
    empty_settings = Settings(_env_file=None)
    monkeypatch.setattr(gha, "get_settings", lambda: empty_settings)
    assert gha.register_github_actions_dispatcher_if_configured() is False
    set_job_dispatcher(None)
    gha.set_scheduler_dispatcher(None)

    # 5. Blank env vars (e.g. unset GitHub Actions secrets) fall back cleanly to defaults
    monkeypatch.setenv("SMTP_PORT", "")
    monkeypatch.setenv("ALLOW_PUBLIC_REGISTRATION", "")
    monkeypatch.setenv("GEMINI_MODEL", "")
    blank_env_settings = Settings(_env_file=None)
    assert blank_env_settings.smtp_port == 587
    assert blank_env_settings.allow_public_registration is False
    assert blank_env_settings.gemini_model == "gemini-3.8-flash"

