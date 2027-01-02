"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized settings for backend services."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Supabase
    supabase_url: Optional[str] = Field(default=None, alias="SUPABASE_URL")
    supabase_service_role_key: Optional[str] = Field(default=None, alias="SUPABASE_SERVICE_ROLE_KEY")

    # Security
    encryption_key: Optional[str] = Field(default=None, alias="ENCRYPTION_KEY")

    # Object Storage (S3-compatible: Backblaze B2 / Cloudflare R2 / MinIO)
    s3_endpoint_url: Optional[str] = Field(default=None, alias="S3_ENDPOINT_URL")
    s3_region: str = Field(default="auto", alias="S3_REGION")
    s3_access_key_id: Optional[str] = Field(default=None, alias="S3_ACCESS_KEY_ID")
    s3_secret_access_key: Optional[str] = Field(default=None, alias="S3_SECRET_ACCESS_KEY")
    s3_bucket_name: Optional[str] = Field(default=None, alias="S3_BUCKET_NAME")
    s3_public_base_url: Optional[str] = Field(default=None, alias="S3_PUBLIC_BASE_URL")

    # Legacy Cloudflare R2 aliases (still supported)
    r2_account_id: Optional[str] = Field(default=None, alias="R2_ACCOUNT_ID")
    r2_access_key_id: Optional[str] = Field(default=None, alias="R2_ACCESS_KEY_ID")
    r2_secret_access_key: Optional[str] = Field(default=None, alias="R2_SECRET_ACCESS_KEY")
    r2_bucket_name: str = Field(default="douyin-temp-media", alias="R2_BUCKET_NAME")
    r2_public_base_url: Optional[str] = Field(default=None, alias="R2_PUBLIC_BASE_URL")

    # AI APIs
    groq_api_key: Optional[str] = Field(default=None, alias="GROQ_API_KEY")
    gemini_api_key: Optional[str] = Field(default=None, alias="GEMINI_API_KEY")
    openrouter_api_key: Optional[str] = Field(default=None, alias="OPENROUTER_API_KEY")
    nvidia_api_key: Optional[str] = Field(default=None, alias="NVIDIA_API_KEY")
    github_models_token: Optional[str] = Field(default=None, alias="GITHUB_MODELS_TOKEN")

    # Model names & per-key fallback chains (max 5 backup models per key)
    gemini_model: str = Field(default="gemini-3.8-flash", alias="GEMINI_MODEL")
    gemini_fallback_models: str = Field(
        default="gemini-3.5-flash-lite,gemini-3.7-flash,gemini-helium,gemini-4-helium,gemini-4-hydrogen",
        alias="GEMINI_FALLBACK_MODELS",
    )
    openrouter_model: str = Field(default="google/gemma-4-31b-it:free", alias="OPENROUTER_MODEL")
    openrouter_fallback_models: str = Field(
        default="google/gemma-4-26b-a4b-it:free,openrouter/free",
        alias="OPENROUTER_FALLBACK_MODELS",
    )
    nvidia_model: str = Field(default="deepseek-ai/deepseek-v3.2", alias="NVIDIA_MODEL")
    nvidia_fallback_models: str = Field(
        default="qwen/qwen3-235b-a22b,meta/llama-3.3-70b-instruct",
        alias="NVIDIA_FALLBACK_MODELS",
    )
    github_model: str = Field(default="openai/gpt-4o-mini", alias="GITHUB_MODEL")
    github_fallback_models: str = Field(
        default="deepseek/DeepSeek-V3-0324,meta/Llama-3.3-70B-Instruct",
        alias="GITHUB_FALLBACK_MODELS",
    )
    groq_whisper_model: str = Field(default="whisper-large-v3-turbo", alias="GROQ_WHISPER_MODEL")
    groq_whisper_fallback_models: str = Field(
        default="whisper-large-v3",
        alias="GROQ_WHISPER_FALLBACK_MODELS",
    )
    groq_llm_model: str = Field(default="qwen/qwen3.8-27b", alias="GROQ_LLM_MODEL")
    groq_llm_fallback_models: str = Field(
        default="openai/gpt-oss-120b,openai/gpt-oss-20b,allam-2-7b",
        alias="GROQ_LLM_FALLBACK_MODELS",
    )

    # Local binaries
    ffmpeg_path: str = Field(default="ffmpeg", alias="FFMPEG_PATH")
    ffprobe_path: str = Field(default="ffprobe", alias="FFPROBE_PATH")

    # TikTok OAuth
    tiktok_client_key: Optional[str] = Field(default=None, alias="TIKTOK_CLIENT_KEY")
    tiktok_client_secret: Optional[str] = Field(default=None, alias="TIKTOK_CLIENT_SECRET")
    tiktok_redirect_uri: Optional[str] = Field(default=None, alias="TIKTOK_REDIRECT_URI")

    # Notifications
    telegram_bot_token: Optional[str] = Field(default=None, alias="TELEGRAM_BOT_TOKEN")
    telegram_chat_id: Optional[str] = Field(default=None, alias="TELEGRAM_CHAT_ID")

    # Commercial SaaS / Access Control / Support / VietQR
    allow_public_registration: bool = Field(default=False, alias="ALLOW_PUBLIC_REGISTRATION")
    zalo_phone: str = Field(default="0868092445", alias="ZALO_PHONE")
    vietqr_bank_id: Optional[str] = Field(default=None, alias="VIETQR_BANK_ID")
    vietqr_account_no: Optional[str] = Field(default=None, alias="VIETQR_ACCOUNT_NO")
    vietqr_account_name: Optional[str] = Field(default=None, alias="VIETQR_ACCOUNT_NAME")

    # Automated Checkout (SePay Webhook + Gmail SMTP App Password)
    sepay_webhook_secret: Optional[str] = Field(default=None, alias="SEPAY_WEBHOOK_SECRET")
    smtp_host: str = Field(default="smtp.gmail.com", alias="SMTP_HOST")
    smtp_port: int = Field(default=587, alias="SMTP_PORT")
    smtp_user: Optional[str] = Field(default=None, alias="SMTP_USER")
    smtp_password: Optional[str] = Field(default=None, alias="SMTP_PASSWORD")
    smtp_from_name: str = Field(default="Sub-Pilot", alias="SMTP_FROM_NAME")
    app_public_url: str = Field(default="https://sub-pilot-delta.vercel.app", alias="APP_PUBLIC_URL")

    # External GitHub Actions Worker Dispatcher (Render Free API -> GitHub Actions 16GB RAM worker)
    github_actions_token: Optional[str] = Field(default=None, alias="GITHUB_ACTIONS_TOKEN")
    github_actions_repo: Optional[str] = Field(default=None, alias="GITHUB_ACTIONS_REPO")
    github_actions_ref: str = Field(default="main", alias="GITHUB_ACTIONS_REF")
    github_actions_workflow: str = Field(default="worker.yml", alias="GITHUB_ACTIONS_WORKFLOW")

    @model_validator(mode="before")
    @classmethod
    def _empty_strings_use_defaults(cls, data: Any) -> Any:
        """Drop blank env values (e.g., unset GitHub Actions secrets) so field defaults apply."""
        if isinstance(data, dict):
            return {k: v for k, v in data.items() if not (isinstance(v, str) and v.strip() == "")}
        return data

    @model_validator(mode="after")
    def _decrypt_encrypted_secrets(self) -> "Settings":
        """Transparently decrypt any `enc:v1:...` secret fields using ENCRYPTION_KEY."""
        from backend.core.crypto import decrypt_secret, is_encrypted_secret

        secret_fields = (
            "supabase_service_role_key",
            "s3_access_key_id",
            "s3_secret_access_key",
            "r2_access_key_id",
            "r2_secret_access_key",
            "groq_api_key",
            "gemini_api_key",
            "openrouter_api_key",
            "nvidia_api_key",
            "github_models_token",
            "tiktok_client_secret",
            "telegram_bot_token",
            "sepay_webhook_secret",
            "smtp_password",
            "github_actions_token",
        )
        for field_name in secret_fields:
            val = getattr(self, field_name, None)
            if isinstance(val, str) and is_encrypted_secret(val):
                setattr(self, field_name, decrypt_secret(val, key=self.encryption_key))
        return self

    # Paths (relative to package root; falls back to /usr/share/fonts/custom on Modal/Docker)
    custom_fonts_dir: Optional[str] = Field(default=None, alias="FONTS_DIR")

    @property
    def presets_dir(self) -> Path:
        return Path(__file__).resolve().parent.parent / "services" / "processor" / "presets"

    @property
    def fonts_dir(self) -> Path:
        if self.custom_fonts_dir:
            return Path(self.custom_fonts_dir)
        local_fonts = self.presets_dir / "fonts"
        if local_fonts.exists() and (any(local_fonts.rglob("*.ttf")) or any(local_fonts.rglob("*.otf"))):
            return local_fonts
        container_fonts = Path("/usr/share/fonts/custom")
        if container_fonts.exists():
            return container_fonts
        return local_fonts

    @staticmethod
    def build_model_chain(primary: str, fallbacks_csv: str, max_fallbacks: int = 5) -> list[str]:
        """Return ordered, deduplicated [primary, *fallbacks[:max_fallbacks]]."""
        chain: list[str] = []
        if primary and primary.strip():
            chain.append(primary.strip())
        backups_added = 0
        for item in (fallbacks_csv or "").split(","):
            name = item.strip()
            if not name or name in chain:
                continue
            chain.append(name)
            backups_added += 1
            if backups_added >= max_fallbacks:
                break
        return chain

    @property
    def gemini_model_chain(self) -> list[str]:
        return self.build_model_chain(self.gemini_model, self.gemini_fallback_models, max_fallbacks=5)

    @property
    def groq_whisper_model_chain(self) -> list[str]:
        return self.build_model_chain(self.groq_whisper_model, self.groq_whisper_fallback_models, max_fallbacks=5)

    @property
    def groq_llm_model_chain(self) -> list[str]:
        return self.build_model_chain(self.groq_llm_model, self.groq_llm_fallback_models, max_fallbacks=5)

    @property
    def openrouter_model_chain(self) -> list[str]:
        return self.build_model_chain(self.openrouter_model, self.openrouter_fallback_models, max_fallbacks=5)

    @property
    def nvidia_model_chain(self) -> list[str]:
        return self.build_model_chain(self.nvidia_model, self.nvidia_fallback_models, max_fallbacks=5)

    @property
    def github_model_chain(self) -> list[str]:
        return self.build_model_chain(self.github_model, self.github_fallback_models, max_fallbacks=5)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
