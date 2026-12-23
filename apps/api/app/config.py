from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = (
        "postgresql+asyncpg://workbeach:workbeach_dev@127.0.0.1:5432/workbeach"
    )
    auth_mode: str = "dev"
    dev_user_id: str = "local-user"
    cors_origins: str = "http://127.0.0.1:5173,http://localhost:5173"

    # OpenAI 兼容模型接口（默认 DeepSeek）；密钥只放服务端 .env，绝不进前端
    llm_base_url: str = "https://api.deepseek.com"
    llm_api_key: str = ""
    llm_model: str = "deepseek-chat"
    llm_enabled: bool = False
    llm_timeout_seconds: float = 30.0
    llm_history_limit: int = 12

    @property
    def llm_ready(self) -> bool:
        return self.llm_enabled and bool(self.llm_api_key.strip())

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
