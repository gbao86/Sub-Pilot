"""Cloudflare R2 (S3-compatible) object storage helper with local-disk fallback for dev."""

import logging
from pathlib import Path
import shutil
from typing import Optional

from backend.core.config import get_settings

logger = logging.getLogger(__name__)

LOCAL_STORAGE_ROOT = Path("output/local_storage")


class StorageError(RuntimeError):
    """Raised when an R2 storage operation fails."""


class R2Storage:
    """Thin boto3 wrapper for Cloudflare R2 upload, download, presigned URLs, and cleanup.

    When R2 credentials are not yet configured locally, transparently stores files under
    `output/local_storage/` and serves preview URLs via FastAPI `/api/media/{key}`.
    """

    def __init__(
        self,
        endpoint_url: Optional[str] = None,
        region_name: Optional[str] = None,
        account_id: Optional[str] = None,
        access_key_id: Optional[str] = None,
        secret_access_key: Optional[str] = None,
        bucket_name: Optional[str] = None,
        public_base_url: Optional[str] = None,
        client: Optional[object] = None,
        local_root: Optional[Path] = None,
    ) -> None:
        settings = get_settings()
        self.account_id = account_id or settings.r2_account_id
        self.endpoint_url = (
            endpoint_url
            or settings.s3_endpoint_url
            or (f"https://{self.account_id}.r2.cloudflarestorage.com" if self.account_id else None)
        )
        self.region_name = region_name or settings.s3_region or "auto"
        self.access_key_id = access_key_id or settings.s3_access_key_id or settings.r2_access_key_id
        self.secret_access_key = (
            secret_access_key or settings.s3_secret_access_key or settings.r2_secret_access_key
        )
        self.bucket_name = bucket_name or settings.s3_bucket_name or settings.r2_bucket_name
        self.public_base_url = (
            public_base_url
            if public_base_url is not None
            else (settings.s3_public_base_url or settings.r2_public_base_url or "")
        ).rstrip("/")
        self._client = client
        self.local_root = local_root or LOCAL_STORAGE_ROOT

    @property
    def is_r2_configured(self) -> bool:
        return self._client is not None or bool(
            self.endpoint_url and self.access_key_id and self.secret_access_key
        )

    @property
    def client(self):
        if self._client is None:
            if not all([self.endpoint_url, self.access_key_id, self.secret_access_key]):
                raise StorageError(
                    "S3/B2/R2 credentials (S3_ENDPOINT_URL, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY) are not configured"
                )
            try:
                import boto3
                from botocore.config import Config
            except ImportError as exc:
                raise StorageError("boto3 is not installed") from exc

            self._client = boto3.client(
                "s3",
                endpoint_url=self.endpoint_url,
                aws_access_key_id=self.access_key_id,
                aws_secret_access_key=self.secret_access_key,
                region_name=self.region_name,
                config=Config(signature_version="s3v4"),
            )
        return self._client

    def _local_path(self, r2_key: str) -> Path:
        return (self.local_root / r2_key.lstrip("/")).resolve()

    def upload_file(self, local_path: Path, r2_key: str, content_type: Optional[str] = None) -> str:
        """Upload a local file to R2 (or local fallback dir) and return its object key."""
        local_path = Path(local_path)
        if not local_path.exists():
            raise FileNotFoundError(f"File to upload does not exist: {local_path}")

        if not self.is_r2_configured:
            dest = self._local_path(r2_key)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(local_path, dest)
            logger.info("Stored locally (R2 unconfigured): %s -> %s", local_path.name, dest)
            return r2_key

        extra_args: dict[str, str] = {}
        if content_type:
            extra_args["ContentType"] = content_type
        elif local_path.suffix.lower() == ".mp4":
            extra_args["ContentType"] = "video/mp4"
        elif local_path.suffix.lower() == ".png":
            extra_args["ContentType"] = "image/png"

        logger.info("Uploading %s -> r2://%s/%s", local_path.name, self.bucket_name, r2_key)
        self.client.upload_file(
            str(local_path),
            self.bucket_name,
            r2_key,
            ExtraArgs=extra_args or None,
        )
        return r2_key

    def download_file(self, r2_key: str, local_path: Path) -> Path:
        """Download an object from R2 (or local fallback dir) to local_path."""
        local_path = Path(local_path)
        local_path.parent.mkdir(parents=True, exist_ok=True)

        if not self.is_r2_configured:
            src = self._local_path(r2_key)
            if not src.exists():
                raise FileNotFoundError(f"Local storage object not found: {src}")
            shutil.copy2(src, local_path)
            return local_path

        logger.info("Downloading r2://%s/%s -> %s", self.bucket_name, r2_key, local_path)
        self.client.download_file(self.bucket_name, r2_key, str(local_path))
        return local_path

    def get_presigned_url(self, r2_key: str, expires_in: int = 3600) -> str:
        """Return a presigned GET URL, public R2 URL, or local FastAPI media URL."""
        if not self.is_r2_configured:
            return f"http://localhost:8000/api/media/{r2_key.lstrip('/')}"
        if self.public_base_url:
            return f"{self.public_base_url}/{r2_key.lstrip('/')}"
        return self.client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self.bucket_name, "Key": r2_key},
            ExpiresIn=expires_in,
        )

    def delete_object(self, r2_key: str) -> None:
        """Delete a single object from R2 (or local fallback dir)."""
        if not r2_key:
            return
        if not self.is_r2_configured:
            self._local_path(r2_key).unlink(missing_ok=True)
            return
        logger.info("Deleting r2://%s/%s", self.bucket_name, r2_key)
        self.client.delete_object(Bucket=self.bucket_name, Key=r2_key)
