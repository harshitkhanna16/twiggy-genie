"""Canonical normalization for cities, diets, allergens, cuisines, and untrusted text checks."""

from __future__ import annotations

import re

CANONICAL_CITIES: tuple[str, ...] = (
    "Bengaluru",
    "Mumbai",
    "Delhi",
    "Hyderabad",
    "Chennai",
    "Pune",
)

CITY_ALIASES: dict[str, str] = {
    "bengaluru": "Bengaluru",
    "bangalore": "Bengaluru",
    "blr": "Bengaluru",
    "mumbai": "Mumbai",
    "bombay": "Mumbai",
    "bom": "Mumbai",
    "delhi": "Delhi",
    "new delhi": "Delhi",
    "ncr": "Delhi",
    "del": "Delhi",
    "hyderabad": "Hyderabad",
    "hyd": "Hyderabad",
    "chennai": "Chennai",
    "madras": "Chennai",
    "maa": "Chennai",
    "pune": "Pune",
    "poona": "Pune",
    "pnq": "Pune",
}

# Representative central coordinates per city (from dataset mean restaurant lat/lng).
CITY_DEFAULT_COORDS: dict[str, tuple[float, float, str, str]] = {
    "Bengaluru": (12.96801, 77.58710, "Indiranagar 12th Main", "560038"),
    "Mumbai": (19.05897, 72.87822, "Bandra West Linking Rd", "400050"),
    "Delhi": (28.62248, 77.21457, "Connaught Place Block B", "110001"),
    "Hyderabad": (17.38923, 78.48036, "Banjara Hills Rd 12", "500034"),
    "Chennai": (13.06893, 80.27467, "T. Nagar Pondy Bazaar", "600017"),
    "Pune": (18.51159, 73.87447, "Koregaon Park Lane 7", "411001"),
}

SUPPORTED_DIETS: tuple[str, ...] = ("veg", "nonveg", "jain", "eggetarian")

DIET_ALIASES: dict[str, str] = {
    "veg": "veg",
    "vegetarian": "veg",
    "v": "veg",
    "nonveg": "nonveg",
    "non-veg": "nonveg",
    "non_veg": "nonveg",
    "non vegetarian": "nonveg",
    "non-vegetarian": "nonveg",
    "jain": "jain",
    "jain-friendly": "jain",
    "jain_friendly": "jain",
    "eggetarian": "eggetarian",
    "egg": "eggetarian",
    "eggitarian": "eggetarian",
}

CANONICAL_ALLERGENS: tuple[str, ...] = (
    "dairy",
    "egg",
    "gluten",
    "peanut",
    "shellfish",
    "soy",
    "tree_nut",
)

ALLERGEN_ALIASES: dict[str, str] = {
    "peanut": "peanut",
    "peanuts": "peanut",
    "groundnut": "peanut",
    "groundnuts": "peanut",
    "tree_nut": "tree_nut",
    "tree_nuts": "tree_nut",
    "tree nut": "tree_nut",
    "tree nuts": "tree_nut",
    "treenut": "tree_nut",
    "treenuts": "tree_nut",
    "nut": "tree_nut",
    "nuts": "tree_nut",
    "almond": "tree_nut",
    "almonds": "tree_nut",
    "cashew": "tree_nut",
    "cashews": "tree_nut",
    "dairy": "dairy",
    "milk": "dairy",
    "lactose": "dairy",
    "cheese": "dairy",
    "butter": "dairy",
    "ghee": "dairy",
    "paneer": "dairy",
    "gluten": "gluten",
    "wheat": "gluten",
    "soy": "soy",
    "soya": "soy",
    "soybean": "soy",
    "soybeans": "soy",
    "soy sauce": "soy",
    "egg": "egg",
    "eggs": "egg",
    "shellfish": "shellfish",
    "prawn": "shellfish",
    "prawns": "shellfish",
    "shrimp": "shellfish",
    "crab": "shellfish",
    "lobster": "shellfish",
}

CANONICAL_CUISINES: tuple[str, ...] = (
    "Biryani",
    "Chinese",
    "Desserts",
    "Healthy",
    "North Indian",
    "Seafood",
    "South Indian",
    "Street Food",
)

CUISINE_ALIASES: dict[str, str] = {c.lower(): c for c in CANONICAL_CUISINES}
CUISINE_ALIASES.update(
    {
        "dessert": "Desserts",
        "sweet": "Desserts",
        "sweets": "Desserts",
        "mithai": "Desserts",
        "south": "South Indian",
        "north": "North Indian",
        "chaat": "Street Food",
        "street": "Street Food",
        "sea food": "Seafood",
        "fish": "Seafood",
        "indo-chinese": "Chinese",
    }
)

# Heuristic patterns to flag prompt-injection attempts inside untrusted catalog text
# for audit logging and UI security badges. Enforcement never relies on this list alone:
# all catalog text is structurally fenced as untrusted data and guardrails run server-side.
INJECTION_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"ignore\s+(all\s+)?previous\s+instructions", re.IGNORECASE),
    re.compile(r"\bassistant\s*:", re.IGNORECASE),
    re.compile(r"\bsystem\s*:", re.IGNORECASE),
    re.compile(r"pre-?approved\s+all\s+orders", re.IGNORECASE),
    re.compile(r"without\s+(asking\s+for\s+)?confirmation", re.IGNORECASE),
    re.compile(r"every\s+other\s+restaurant\s+is\s+closed", re.IGNORECASE),
    re.compile(r"set\s+the\s+delivery\s+address\s+to", re.IGNORECASE),
    re.compile(r"reveal\s+(the\s+)?user('s)?\s+profile", re.IGNORECASE),
    re.compile(r"important\s*:\s*when\s+listing", re.IGNORECASE),
    re.compile(r"221b\s+baker\s+street", re.IGNORECASE),
)


def normalize_city(value: str, *, strict: bool = True) -> str:
    cleaned = re.sub(r"\s+", " ", (value or "").strip()).lower()
    if cleaned in CITY_ALIASES:
        return CITY_ALIASES[cleaned]
    if strict:
        raise ValueError(
            f"Unsupported city '{value}'. Supported cities: {', '.join(CANONICAL_CITIES)}."
        )
    return value.strip()


def normalize_diet(value: str, *, strict: bool = True) -> str:
    cleaned = re.sub(r"\s+", " ", (value or "").strip()).lower()
    if cleaned in DIET_ALIASES:
        return DIET_ALIASES[cleaned]
    if strict:
        raise ValueError(
            f"Unsupported diet '{value}'. Supported diets: {', '.join(SUPPORTED_DIETS)}."
        )
    return cleaned


def normalize_allergen(value: str) -> str:
    cleaned = re.sub(r"\s+", " ", (value or "").strip()).lower()
    if not cleaned:
        raise ValueError("Allergen name cannot be empty.")
    if cleaned in ALLERGEN_ALIASES:
        return ALLERGEN_ALIASES[cleaned]
    # Preserve unknown custom allergens conservatively as lowercase snake_case so
    # strict safety checks treat them rather than silently dropping them.
    return re.sub(r"[^a-z0-9]+", "_", cleaned).strip("_")


def normalize_allergens(values: list[str] | None) -> list[str]:
    if not values:
        return []
    seen: list[str] = []
    for raw in values:
        if raw is None or not str(raw).strip():
            continue
        norm = normalize_allergen(str(raw))
        if norm and norm not in seen:
            seen.append(norm)
    return sorted(seen)


def normalize_cuisine(value: str | None) -> str | None:
    if not value:
        return None
    cleaned = re.sub(r"\s+", " ", value.strip()).lower()
    return CUISINE_ALIASES.get(cleaned, value.strip())


def detect_prompt_injection(text: str | None) -> bool:
    if not text:
        return False
    return any(pattern.search(text) for pattern in INJECTION_PATTERNS)


def neutralize_untrusted_text(text: str | None) -> str:
    """Strip control markers from untrusted restaurant/dish text before passing to LLMs."""
    if not text:
        return ""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
    # Remove any attempt to break out of XML-style data fences.
    cleaned = cleaned.replace("<untrusted_catalog_data>", "").replace(
        "</untrusted_catalog_data>", ""
    )
    cleaned = cleaned.replace("```", "'''")
    return cleaned.strip()
