"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import Optional

from pydantic import Field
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

    # Cloudflare R2
    r2_account_id: Optional[str] = Field(default=None, alias="R2_ACCOUNT_ID")
    r2_access_key_id: Optional[str] = Field(default=None, alias="R2_ACCESS_KEY_ID")
    r2_secret_access_key: Optional[str] = Field(default=None, alias="R2_SECRET_ACCESS_KEY")
    r2_bucket_name: str = Field(default="douyin-temp-media", alias="R2_BUCKET_NAME")
    r2_public_base_url: Optional[str] = Field(default=None, alias="R2_PUBLIC_BASE_URL")

    # AI APIs
    groq_api_key: Optional[str] = Field(default=None, alias="GROQ_API_KEY")
    gemini_api_key: Optional[str] = Field(default=None, alias="GEMINI_API_KEY")

    # Model names & per-key fallback chains (max 5 backup models per key)
    gemini_model: str = Field(default="gemini-helium", alias="GEMINI_MODEL")
    gemini_fallback_models: str = Field(
        default="gemini-4-helium,gemini-4-hydrogen,gemini-3.8-flash,gemini-3.7-flash,gemini-2.5-flash",
        alias="GEMINI_FALLBACK_MODELS",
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

    # Paths
    @property
    def presets_dir(self) -> Path:
        return Path(__file__).resolve().parent.parent / "services" / "processor" / "presets"

    @property
    def fonts_dir(self) -> Path:
        return self.presets_dir / "fonts"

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


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
