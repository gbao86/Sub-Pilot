"""Supabase PostgreSQL database client and typed repository helpers."""

from datetime import datetime, timezone
from functools import lru_cache
import logging
from typing import Any, Optional

from backend.core.config import get_settings

logger = logging.getLogger(__name__)


class DatabaseError(RuntimeError):
    """Raised when a Supabase database operation fails."""


class Database:
    """Thin repository wrapper over the Supabase Python client."""

    def __init__(
        self,
        url: Optional[str] = None,
        service_role_key: Optional[str] = None,
        client: Optional[Any] = None,
    ) -> None:
        settings = get_settings()
        self.url = url or settings.supabase_url
        self.service_role_key = service_role_key or settings.supabase_service_role_key
        self._client = client

    @property
    def client(self) -> Any:
        if self._client is None:
            if not self.url or not self.service_role_key:
                raise DatabaseError(
                    "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured"
                )
            try:
                from supabase import create_client
            except ImportError as exc:
                raise DatabaseError("supabase package is not installed") from exc
            self._client = create_client(self.url, self.service_role_key)
        return self._client

    # --- Users ---

    def get_user_by_email(self, email: str) -> Optional[dict[str, Any]]:
        res = self.client.table("users").select("*").eq("email", email.strip().lower()).limit(1).execute()
        rows = res.data or []
        return rows[0] if rows else None

    def get_user_by_id(self, user_id: str) -> Optional[dict[str, Any]]:
        res = self.client.table("users").select("*").eq("id", user_id).limit(1).execute()
        rows = res.data or []
        return rows[0] if rows else None

    def count_users(self) -> int:
        res = self.client.table("users").select("id").execute()
        return len(res.data or [])

    def list_users(self, limit: int = 200) -> list[dict[str, Any]]:
        res = (
            self.client.table("users")
            .select("*")
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
        )
        return list(res.data or [])

    def create_user(self, data: dict[str, Any]) -> dict[str, Any]:
        res = self.client.table("users").insert(data).execute()
        return res.data[0]

    def update_user(self, user_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        res = self.client.table("users").update(updates).eq("id", user_id).execute()
        rows = res.data or []
        return rows[0] if rows else None

    def delete_user(self, user_id: str) -> bool:
        res = self.client.table("users").delete().eq("id", user_id).execute()
        return bool(res.data)

    def count_user_jobs_since(self, user_id: str, since_iso: str) -> int:
        res = (
            self.client.table("video_jobs")
            .select("id")
            .eq("user_id", user_id)
            .gte("created_at", since_iso)
            .execute()
        )
        return len(res.data or [])

    def claim_legacy_records(self, user_id: str) -> None:
        """Assign pre-auth rows (where user_id IS NULL) to the first registered admin user."""
        for table in ("channels", "video_jobs", "scheduled_posts"):
            self.client.table(table).update({"user_id": user_id}).is_("user_id", "null").execute()

    # --- Channels ---

    def list_channels(
        self, active_only: bool = False, user_id: Optional[str] = None
    ) -> list[dict[str, Any]]:
        query = self.client.table("channels").select("*").order("created_at", desc=True)
        if active_only:
            query = query.eq("is_active", True)
        if user_id is not None:
            query = query.eq("user_id", user_id)
        res = query.execute()
        return list(res.data or [])

    def get_channel(self, channel_id: str) -> Optional[dict[str, Any]]:
        res = self.client.table("channels").select("*").eq("id", channel_id).limit(1).execute()
        rows = res.data or []
        return rows[0] if rows else None

    def create_channel(self, data: dict[str, Any]) -> dict[str, Any]:
        res = self.client.table("channels").insert(data).execute()
        return res.data[0]

    def update_channel(self, channel_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        res = self.client.table("channels").update(updates).eq("id", channel_id).execute()
        rows = res.data or []
        return rows[0] if rows else None

    def delete_channel(self, channel_id: str) -> bool:
        res = self.client.table("channels").delete().eq("id", channel_id).execute()
        return bool(res.data)

    # --- Downloader Providers ---

    def list_providers(self) -> list[dict[str, Any]]:
        res = (
            self.client.table("downloader_providers")
            .select("*")
            .order("priority", desc=False)
            .execute()
        )
        return list(res.data or [])

    def update_provider(self, provider_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        res = (
            self.client.table("downloader_providers")
            .update(updates)
            .eq("id", provider_id)
            .execute()
        )
        rows = res.data or []
        return rows[0] if rows else None

    # --- Video Jobs ---

    def list_jobs(
        self,
        status: Optional[str] = None,
        limit: int = 50,
        user_id: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        query = (
            self.client.table("video_jobs")
            .select("*")
            .order("created_at", desc=True)
            .limit(limit)
        )
        if status:
            query = query.eq("status", status)
        if user_id is not None:
            query = query.eq("user_id", user_id)
        res = query.execute()
        return list(res.data or [])

    def get_job(self, job_id: str) -> Optional[dict[str, Any]]:
        res = self.client.table("video_jobs").select("*").eq("id", job_id).limit(1).execute()
        rows = res.data or []
        return rows[0] if rows else None

    def create_job(self, data: dict[str, Any]) -> dict[str, Any]:
        res = self.client.table("video_jobs").insert(data).execute()
        return res.data[0]

    def update_job(self, job_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        res = self.client.table("video_jobs").update(updates).eq("id", job_id).execute()
        rows = res.data or []
        return rows[0] if rows else None

    def delete_job(self, job_id: str) -> bool:
        res = self.client.table("video_jobs").delete().eq("id", job_id).execute()
        return bool(res.data)

    # --- Scheduled Posts ---

    def list_scheduled_posts(
        self,
        status: Optional[str] = None,
        limit: int = 100,
        user_id: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        query = (
            self.client.table("scheduled_posts")
            .select("*")
            .order("scheduled_at", desc=False)
            .limit(limit)
        )
        if status:
            query = query.eq("status", status)
        if user_id is not None:
            query = query.eq("user_id", user_id)
        res = query.execute()
        return list(res.data or [])

    def get_due_scheduled_posts(self, now_iso: Optional[str] = None) -> list[dict[str, Any]]:
        ts = now_iso or datetime.now(timezone.utc).isoformat()
        res = (
            self.client.table("scheduled_posts")
            .select("*")
            .eq("status", "PENDING")
            .lte("scheduled_at", ts)
            .order("scheduled_at", desc=False)
            .execute()
        )
        return list(res.data or [])

    def get_scheduled_post(self, post_id: str) -> Optional[dict[str, Any]]:
        res = self.client.table("scheduled_posts").select("*").eq("id", post_id).limit(1).execute()
        rows = res.data or []
        return rows[0] if rows else None

    def create_scheduled_post(self, data: dict[str, Any]) -> dict[str, Any]:
        res = self.client.table("scheduled_posts").insert(data).execute()
        return res.data[0]

    def update_scheduled_post(self, post_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        res = self.client.table("scheduled_posts").update(updates).eq("id", post_id).execute()
        rows = res.data or []
        return rows[0] if rows else None

    def delete_scheduled_post(self, post_id: str) -> bool:
        res = self.client.table("scheduled_posts").delete().eq("id", post_id).execute()
        return bool(res.data)

    # --- Payment Orders (Automated VietQR / SePay Checkout) ---

    def create_payment_order(self, data: dict[str, Any]) -> dict[str, Any]:
        res = self.client.table("payment_orders").insert(data).execute()
        return res.data[0]

    def get_payment_order_by_code(self, order_code: str) -> Optional[dict[str, Any]]:
        res = (
            self.client.table("payment_orders")
            .select("*")
            .eq("order_code", order_code.strip().upper())
            .limit(1)
            .execute()
        )
        rows = res.data or []
        return rows[0] if rows else None

    def get_payment_order_by_id(self, order_id: str) -> Optional[dict[str, Any]]:
        res = self.client.table("payment_orders").select("*").eq("id", order_id).limit(1).execute()
        rows = res.data or []
        return rows[0] if rows else None

    def get_payment_order_by_bank_tx(self, bank_tx_id: str) -> Optional[dict[str, Any]]:
        res = (
            self.client.table("payment_orders")
            .select("*")
            .eq("bank_tx_id", str(bank_tx_id))
            .limit(1)
            .execute()
        )
        rows = res.data or []
        return rows[0] if rows else None

    def update_payment_order(self, order_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        res = self.client.table("payment_orders").update(updates).eq("id", order_id).execute()
        rows = res.data or []
        return rows[0] if rows else None

    def delete_payment_order(self, order_id: str) -> bool:
        res = self.client.table("payment_orders").delete().eq("id", order_id).execute()
        return bool(res.data)

    def list_payment_orders(self, limit: int = 100) -> list[dict[str, Any]]:
        res = (
            self.client.table("payment_orders")
            .select("*")
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
        )
        return list(res.data or [])


@lru_cache(maxsize=1)
def get_db() -> Database:
    """Return cached Database singleton."""
    return Database()
