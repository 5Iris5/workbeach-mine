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
    auth_session_secret: str = ""
    auth_session_ttl_hours: int = 24 * 7
    auth_cookie_secure: bool = False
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

    @property
    def session_signing_key(self) -> bytes | None:
        """cookie 模式必须配置 AUTH_SESSION_SECRET，dev 模式使用固定开发密钥。"""
        if self.auth_session_secret.strip():
            return self.auth_session_secret.strip().encode("utf-8")
        if self.auth_mode == "dev":
            return b"oneday-dev-only-session-key-do-not-use-in-production"
        return None

    @property
    def session_max_age(self) -> int:
        return max(1, self.auth_session_ttl_hours) * 3600


@lru_cache
def get_settings() -> Settings:
    return Settings()
