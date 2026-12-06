from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://speakease:speakease@localhost:5432/speakease"
    jwt_secret: str = "dev-change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24 * 7
    environment: str = "development"

    # Primary AI provider (Groq, OpenAI, or any compatible endpoint)
    openai_api_key: str = ""
    openai_base_url: str = "https://api.openai.com/v1"
    openai_chat_model: str = "gpt-4o-mini"
    openai_stt_model: str = "whisper-1"

    # Separate TTS provider (optional)
    openai_tts_key: str = ""
    openai_tts_base_url: str = "https://api.openai.com/v1"
    openai_tts_model: str = "tts-1"

    # Azure Speech
    azure_speech_key: str = ""
    azure_speech_region: str = ""

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def llm_configured(self) -> bool:
        return bool(self.openai_api_key.strip())

    @property
    def tts_configured(self) -> bool:
        return (
            bool(self.azure_speech_key.strip() and self.azure_speech_region.strip())
            or bool(self.openai_tts_key.strip())
            or bool(self.openai_api_key.strip() and "groq" not in self.openai_base_url.lower())
        )

    @property
    def pronunciation_configured(self) -> bool:
        return bool(self.azure_speech_key.strip() and self.azure_speech_region.strip())

    @property
    def effective_tts_key(self) -> str:
        if self.openai_tts_key.strip():
            return self.openai_tts_key.strip()
        if self.openai_api_key.strip() and "groq" not in self.openai_base_url.lower():
            return self.openai_api_key.strip()
        return ""

    @property
    def effective_tts_base_url(self) -> str:
        if self.openai_tts_key.strip():
            return self.openai_tts_base_url.rstrip("/")
        if self.openai_api_key.strip() and "groq" not in self.openai_base_url.lower():
            return self.openai_base_url.rstrip("/")
        return self.openai_tts_base_url.rstrip("/")

    def get_database_url(self) -> str:
        """Normalize database URL — Render provides postgres:// but psycopg needs postgresql+psycopg://"""
        url = self.database_url
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql+psycopg://", 1)
        elif url.startswith("postgresql://") and "+psycopg" not in url:
            url = url.replace("postgresql://", "postgresql+psycopg://", 1)
        return url


settings = Settings()
