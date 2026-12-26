"""Environment-driven application configuration with zero hardcoded secrets."""

from __future__ import annotations

import os
import secrets
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[1]
PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = PROJECT_ROOT / "data" / "twiggy.db"


def _default_dataset_dir() -> str:
    bundled = BACKEND_ROOT / "data" / "raw"
    if (bundled / "restaurants.json").exists() and (bundled / "dishes.json").exists():
        return str(bundled)
    return str(PROJECT_ROOT / "data" / "raw")


def _default_database_url() -> str:
    # Support Vercel Marketplace Neon / Supabase Postgres variables automatically.
    for var in ("DATABASE_URL", "POSTGRES_URL", "POSTGRES_PRISMA_URL"):
        val = os.environ.get(var, "").strip()
        if val:
            return val
    return f"sqlite:///{DEFAULT_DB_PATH}"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Twiggy Genie API"
    environment: Literal["development", "test", "production"] = "development"
    debug: bool = False

    # Database: PostgreSQL in production/Docker/Vercel, SQLite locally if unset.
    database_url: str = ""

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

    # Dataset path (prefers bundled backend/data/raw for self-contained Vercel/Docker builds)
    dataset_dir: str = ""

    @property
    def is_vercel(self) -> bool:
        return bool(os.environ.get("VERCEL"))

    @property
    def should_run_lifecycle_worker(self) -> bool:
        # Serverless functions advance orders lazily on read/stream; never spawn orphan loops.
        return self.enable_lifecycle_worker and not self.is_vercel

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_postgres_url(cls, value: str) -> str:
        raw = (value or "").strip() or _default_database_url()
        # Render / Heroku / Neon style postgres:// URLs -> SQLAlchemy psycopg v3 driver.
        if raw.startswith("postgres://"):
            return raw.replace("postgres://", "postgresql+psycopg://", 1)
        if raw.startswith("postgresql://") and "+psycopg" not in raw:
            return raw.replace("postgresql://", "postgresql+psycopg://", 1)
        return raw

    @field_validator("dataset_dir", mode="before")
    @classmethod
    def resolve_dataset_dir(cls, value: str) -> str:
        raw = (value or "").strip()
        return raw or _default_dataset_dir()

    def model_post_init(self, __context) -> None:
        if not self.database_url:
            object.__setattr__(self, "database_url", self.normalize_postgres_url(""))
        if not self.dataset_dir:
            object.__setattr__(self, "dataset_dir", _default_dataset_dir())

    def resolved_jwt_secret(self) -> str:
        if self.jwt_secret_key and len(self.jwt_secret_key) >= 16:
            return self.jwt_secret_key
        if self.environment == "production" or os.environ.get("VERCEL_ENV") == "production":
            raise RuntimeError(
                "JWT_SECRET_KEY must be set to a cryptographically strong value (>=16 chars) in production."
            )
        # Process-scoped ephemeral secret for local development / tests without hardcoded keys.
        return _EPHEMERAL_DEV_SECRET

    def cors_origin_list(self) -> list[str]:
        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        for env_key in ("VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
            host = os.environ.get(env_key, "").strip()
            if host:
                url = host if host.startswith("http") else f"https://{host}"
                if url not in origins:
                    origins.append(url)
        return origins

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
