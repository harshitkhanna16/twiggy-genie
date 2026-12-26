"""Environment-driven application configuration with zero hardcoded secrets."""

from __future__ import annotations

import secrets
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = PROJECT_ROOT / "data" / "twiggy.db"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Twiggy Genie API"
    environment: Literal["development", "test", "production"] = "development"
    debug: bool = False

    # Database: PostgreSQL in production/Docker, SQLite locally if unset.
    database_url: str = f"sqlite:///{DEFAULT_DB_PATH}"

    # Auth / JWT (if unset in dev/test, generates ephemeral CSPRNG secret per process;
    # in production, set JWT_SECRET_KEY explicitly in environment).
    jwt_secret_key: str = ""
    jwt_algorithm: str = "HS256"
    jwt_issuer: str = "twiggy-genie"
    jwt_audience: str = "twiggy-genie-clients"
    jwt_expire_minutes: int = 120
    eval_token_expire_minutes: int = 180

    # CORS
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Pricing & Fees (INR)
    gst_rate: float = 0.05
    delivery_fee_inr: float = 25.0
    platform_fee_inr: float = 5.0
    high_value_threshold_inr: float = 2000.0

    # Confirmation security
    confirmation_ttl_seconds: int = 300  # 5 minutes

    # Order lifecycle simulator
    enable_lifecycle_worker: bool = True
    lifecycle_poll_seconds: float = 2.0
    lifecycle_step_seconds: int = 20  # seconds per transition in demo/eval mode

    # Delivery ETA model
    travel_base_minutes: float = 3.0
    travel_minutes_per_km: float = 2.1
    city_traffic_multiplier: float = 1.15
    road_tortuosity_factor: float = 1.25

    # AI Agent configuration
    llm_provider: Literal["auto", "gemini", "openai", "mock"] = "auto"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    openai_api_key: str = ""
    openai_base_url: str = "https://api.openai.com/v1"
    openai_model: str = "gpt-4o-mini"

    # MCP server
    mcp_public_url: str = "http://127.0.0.1:8000/mcp"
    mcp_transport_mode: Literal["sdk_direct", "http"] = "sdk_direct"

    # Dataset path
    dataset_dir: str = str(PROJECT_ROOT / "data" / "raw")

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_postgres_url(cls, value: str) -> str:
        if not value:
            return f"sqlite:///{DEFAULT_DB_PATH}"
        # Render / Heroku style postgres:// URLs -> SQLAlchemy psycopg v3 driver.
        if value.startswith("postgres://"):
            return value.replace("postgres://", "postgresql+psycopg://", 1)
        if value.startswith("postgresql://") and "+psycopg" not in value:
            return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value

    def resolved_jwt_secret(self) -> str:
        if self.jwt_secret_key and len(self.jwt_secret_key) >= 16:
            return self.jwt_secret_key
        if self.environment == "production":
            raise RuntimeError(
                "JWT_SECRET_KEY must be set to a cryptographically strong value (>=16 chars) in production."
            )
        # Process-scoped ephemeral secret for local development / tests without hardcoded keys.
        return _EPHEMERAL_DEV_SECRET

    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    def active_llm_mode(self) -> str:
        if self.llm_provider == "mock":
            return "mock"
        if self.llm_provider == "gemini" and self.gemini_api_key:
            return "gemini"
        if self.llm_provider == "openai" and self.openai_api_key:
            return "openai"
        if self.llm_provider == "auto":
            if self.gemini_api_key:
                return "gemini"
            if self.openai_api_key:
                return "openai"
        return "mock"


_EPHEMERAL_DEV_SECRET = secrets.token_urlsafe(48)


@lru_cache
def get_settings() -> Settings:
    return Settings()
