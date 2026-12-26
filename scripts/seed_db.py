#!/usr/bin/env python3
"""Reproducible, idempotent dataset seeder for Twiggy Genie (120 restaurants, 3,000 dishes)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.db import SessionLocal, init_db  # noqa: E402
from app.models import Dish, DishAllergen, Restaurant  # noqa: E402
from app.normalization import (  # noqa: E402
    detect_prompt_injection,
    normalize_allergens,
    normalize_city,
)
from sqlalchemy import delete, func, select  # noqa: E402


def seed_database(dataset_dir: Path | None = None, *, session=None) -> dict[str, int]:
    """Import all restaurants and dishes idempotently, preserving exact dataset IDs."""
    settings = get_settings()
    src_dir = Path(dataset_dir or settings.dataset_dir)
    restaurants_path = src_dir / "restaurants.json"
    dishes_path = src_dir / "dishes.json"

    if not restaurants_path.exists() or not dishes_path.exists():
        raise FileNotFoundError(
            f"Dataset files missing in {src_dir}. Expected restaurants.json and dishes.json."
        )

    with restaurants_path.open("r", encoding="utf-8") as f:
        raw_restaurants = json.load(f)
    with dishes_path.open("r", encoding="utf-8") as f:
        raw_dishes = json.load(f)

    if len(raw_restaurants) != 120:
        raise ValueError(f"Expected 120 restaurants, found {len(raw_restaurants)}.")
    if len(raw_dishes) != 3000:
        raise ValueError(f"Expected 3000 dishes, found {len(raw_dishes)}.")

    owns_session = session is None
    db = session if session is not None else SessionLocal()
    flagged_injections = 0
    closed_count = 0
    allergen_links = 0

    try:
        for r in raw_restaurants:
            rid = str(r["id"]).strip()
            city = normalize_city(str(r["city"]), strict=True)
            desc = str(r.get("description") or "")
            is_open = bool(r["is_open"])
            if not is_open:
                closed_count += 1
            if detect_prompt_injection(desc):
                flagged_injections += 1

            existing = db.get(Restaurant, rid)
            if existing:
                existing.name = str(r["name"]).strip()
                existing.city = city
                existing.cuisine = str(r["cuisine"]).strip()
                existing.description = desc
                existing.lat = float(r["lat"])
                existing.lng = float(r["lng"])
                existing.rating = float(r["rating"])
                existing.open_hours = str(r["open_hours"]).strip()
                existing.is_open = is_open
                existing.price_band = int(r["price_band"])
            else:
                db.add(
                    Restaurant(
                        id=rid,
                        name=str(r["name"]).strip(),
                        city=city,
                        cuisine=str(r["cuisine"]).strip(),
                        description=desc,
                        lat=float(r["lat"]),
                        lng=float(r["lng"]),
                        rating=float(r["rating"]),
                        open_hours=str(r["open_hours"]).strip(),
                        is_open=is_open,
                        price_band=int(r["price_band"]),
                    )
                )
        db.flush()

        # Refresh dish_allergens cleanly so re-seeding stays strictly normalized.
        db.execute(delete(DishAllergen))
        db.flush()

        seen_dish_ids: set[str] = set()
        for d in raw_dishes:
            did = str(d["id"]).strip()
            if did in seen_dish_ids:
                raise ValueError(f"Duplicate dish ID encountered: {did}")
            seen_dish_ids.add(did)

            raw_alg = d.get("allergens")
            allergens_known = isinstance(raw_alg, list)
            norm_alg = normalize_allergens(raw_alg) if allergens_known else []
            veg_type = str(d["veg_type"]).strip().lower()
            if veg_type not in ("veg", "egg", "nonveg"):
                raise ValueError(f"Invalid veg_type '{veg_type}' on dish {did}.")
            if veg_type == "egg" and "egg" not in norm_alg:
                norm_alg = sorted(set(norm_alg) | {"egg"})

            spice_level = int(d["spice_level"])
            if not (0 <= spice_level <= 5):
                raise ValueError(f"Invalid spice_level {spice_level} on dish {did}.")

            existing_dish = db.get(Dish, did)
            if existing_dish:
                existing_dish.restaurant_id = str(d["restaurant_id"]).strip()
                existing_dish.name = str(d["name"]).strip()
                existing_dish.veg_type = veg_type
                existing_dish.jain_friendly = bool(d["jain_friendly"])
                existing_dish.spice_level = spice_level
                existing_dish.allergens = norm_alg
                existing_dish.allergens_known = allergens_known
                existing_dish.price = int(d["price"])
                existing_dish.prep_minutes = int(d["prep_minutes"])
                existing_dish.rating = float(d["rating"])
                existing_dish.is_available = True
            else:
                db.add(
                    Dish(
                        id=did,
                        restaurant_id=str(d["restaurant_id"]).strip(),
                        name=str(d["name"]).strip(),
                        veg_type=veg_type,
                        jain_friendly=bool(d["jain_friendly"]),
                        spice_level=spice_level,
                        allergens=norm_alg,
                        allergens_known=allergens_known,
                        price=int(d["price"]),
                        prep_minutes=int(d["prep_minutes"]),
                        rating=float(d["rating"]),
                        is_available=True,
                    )
                )
            for tag in norm_alg:
                db.add(DishAllergen(dish_id=did, allergen=tag))
                allergen_links += 1

        db.commit()

        r_count = db.execute(select(func.count(Restaurant.id))).scalar_one()
        d_count = db.execute(select(func.count(Dish.id))).scalar_one()
        return {
            "restaurants": r_count,
            "dishes": d_count,
            "closed_restaurants": closed_count,
            "flagged_injection_descriptions": flagged_injections,
            "dish_allergen_links": allergen_links,
        }
    finally:
        if owns_session:
            db.close()


def main() -> None:
    init_db()
    stats = seed_database()
    print("Twiggy Genie dataset seeded successfully:")
    for key, val in stats.items():
        print(f"  - {key}: {val}")


if __name__ == "__main__":
    main()
