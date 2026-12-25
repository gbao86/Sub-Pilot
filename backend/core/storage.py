"""Cloudflare R2 (S3-compatible) object storage helper for temporary media files."""

import logging
from pathlib import Path
from typing import Optional

from backend.core.config import get_settings

logger = logging.getLogger(__name__)


class StorageError(RuntimeError):
    """Raised when an R2 storage operation fails."""


class R2Storage:
    """Thin boto3 wrapper for Cloudflare R2 upload, download, presigned URLs, and cleanup."""

    def __init__(
        self,
        account_id: Optional[str] = None,
        access_key_id: Optional[str] = None,
        secret_access_key: Optional[str] = None,
        bucket_name: Optional[str] = None,
        public_base_url: Optional[str] = None,
        client: Optional[object] = None,
    ) -> None:
        settings = get_settings()
        self.account_id = account_id or settings.r2_account_id
        self.access_key_id = access_key_id or settings.r2_access_key_id
        self.secret_access_key = secret_access_key or settings.r2_secret_access_key
        self.bucket_name = bucket_name or settings.r2_bucket_name
        self.public_base_url = (public_base_url or settings.r2_public_base_url or "").rstrip("/")
        self._client = client

    @property
    def client(self):
        if self._client is None:
            if not all([self.account_id, self.access_key_id, self.secret_access_key]):
                raise StorageError(
                    "R2 credentials (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY) are not configured"
                )
            try:
                import boto3
                from botocore.config import Config
            except ImportError as exc:
                raise StorageError("boto3 is not installed") from exc

            endpoint_url = f"https://{self.account_id}.r2.cloudflarestorage.com"
            self._client = boto3.client(
                "s3",
                endpoint_url=endpoint_url,
                aws_access_key_id=self.access_key_id,
                aws_secret_access_key=self.secret_access_key,
                region_name="auto",
                config=Config(signature_version="s3v4"),
            )
        return self._client

    def upload_file(self, local_path: Path, r2_key: str, content_type: Optional[str] = None) -> str:
        """Upload a local file to R2 and return its object key."""
        local_path = Path(local_path)
        if not local_path.exists():
            raise FileNotFoundError(f"File to upload does not exist: {local_path}")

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
        """Download an R2 object to a local path."""
        local_path = Path(local_path)
        local_path.parent.mkdir(parents=True, exist_ok=True)
        logger.info("Downloading r2://%s/%s -> %s", self.bucket_name, r2_key, local_path)
        self.client.download_file(self.bucket_name, r2_key, str(local_path))
        return local_path

    def get_presigned_url(self, r2_key: str, expires_in: int = 3600) -> str:
        """Return a presigned GET URL (or public URL if R2_PUBLIC_BASE_URL is configured)."""
        if self.public_base_url:
            return f"{self.public_base_url}/{r2_key.lstrip('/')}"
        return self.client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self.bucket_name, "Key": r2_key},
            ExpiresIn=expires_in,
        )

    def delete_object(self, r2_key: str) -> None:
        """Delete a single object from R2."""
        if not r2_key:
            return
        logger.info("Deleting r2://%s/%s", self.bucket_name, r2_key)
        self.client.delete_object(Bucket=self.bucket_name, Key=r2_key)
