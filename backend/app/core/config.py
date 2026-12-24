from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = (
        "postgresql+asyncpg://postgres:local_dev_password"
        "@localhost:5433/rag_knowledge_base"
    )
    embedding_provider: Literal["gemini", "openai"] = "gemini"
    chat_provider: Literal["gemini", "openai"] = "gemini"
    gemini_api_key: str | None = None
    openai_api_key: str | None = None
    embedding_model: str = "gemini-embedding-001"
    embedding_dim: int = Field(default=768, gt=0)
    chat_model: str = "gemini-2.0-flash"
    top_k_default: int = Field(default=5, gt=0)

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
