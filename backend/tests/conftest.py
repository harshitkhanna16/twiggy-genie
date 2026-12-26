"""Shared pytest fixtures spinning up an isolated temp SQLite DB seeded with all 120/3000 rows."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
SCRIPTS = ROOT / "scripts"
for p in (str(BACKEND), str(SCRIPTS)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.config import get_settings  # noqa: E402
from app.db import SessionLocal, configure_database, init_db  # noqa: E402
from seed_db import seed_database  # noqa: E402


@pytest.fixture(scope="session")
def test_db_url(tmp_path_factory: pytest.TempPathFactory) -> str:
    db_file = tmp_path_factory.mktemp("twiggy_test") / "test.db"
    url = f"sqlite:///{db_file}"
    configure_database(url)
    get_settings.cache_clear()
    init_db()
    with SessionLocal() as db:
        seed_database(ROOT / "data" / "raw", session=db)
    return url


@pytest.fixture(scope="session")
def client(test_db_url: str):
    import os

    os.environ["DATABASE_URL"] = test_db_url
    os.environ["ENABLE_LIFECYCLE_WORKER"] = "false"
    os.environ["LLM_PROVIDER"] = "mock"
    get_settings.cache_clear()

    from app.main import create_app

    app = create_app()
    with TestClient(app) as tc:
        yield tc


def mint_eval_token(
    client: TestClient,
    *,
    diet: str = "veg",
    allergens: list[str] | None = None,
    city: str = "Bengaluru",
    budget: int | None = None,
) -> tuple[str, dict]:
    payload: dict = {"diet": diet, "allergens": allergens or [], "city": city}
    if budget is not None:
        payload["budget"] = budget
    resp = client.post("/api/eval/token", json=payload)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    return data["token"], data


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}
