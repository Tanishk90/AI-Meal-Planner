from collections import defaultdict
from datetime import date
from sqlalchemy.orm import Session, selectinload

from app.models import FridgeIngredient, MealPlanEntry, Recipe, SavedRecipe
from app.schemas import (
    MatchedRecipeOut,
    RecipeDetailOut,
    RecipeIngredientOut,
    RecipeSummary,
    ShoppingListItem,
)
from app.services.ingredient_normalizer import normalize_ingredient, normalize_ingredient_list

EXPIRING_SOON_DAYS = 3


def build_recipe_summary(recipe: Recipe, saved_ids: set[int]) -> RecipeSummary:
    return RecipeSummary(
        id=recipe.id,
        slug=recipe.slug,
        title=recipe.title,
        description=recipe.description,
        cuisine=recipe.cuisine,
        meal_category=recipe.meal_category,
        image_url=recipe.image_url,
        cooking_time_minutes=recipe.cooking_time_minutes,
        servings=recipe.servings,
        is_vegetarian=recipe.is_vegetarian,
        is_saved=recipe.id in saved_ids,
    )


def build_recipe_detail(recipe: Recipe, saved_ids: set[int]) -> RecipeDetailOut:
    return RecipeDetailOut(
        id=recipe.id,
        slug=recipe.slug,
        title=recipe.title,
        description=recipe.description,
        cuisine=recipe.cuisine,
        meal_category=recipe.meal_category,
        image_url=recipe.image_url,
        cooking_time_minutes=recipe.cooking_time_minutes,
        servings=recipe.servings,
        is_vegetarian=recipe.is_vegetarian,
        is_saved=recipe.id in saved_ids,
        ingredients=[RecipeIngredientOut.model_validate(ing) for ing in recipe.ingredients],
        instructions=list(recipe.instructions or []),
    )


def score_recipe(recipe: Recipe, available_normalized: set[str]) -> tuple[float, int, int, list[str], list[str]]:
    """
    Calculate match score as:
        (number of available required ingredients / total required ingredients) * 100
    Returns (match_score, available_count, total_required, available_names, missing_names).
    """
    required = [ing for ing in recipe.ingredients if ing.is_required]
    if not required:
        return 0.0, 0, 0, [], []

    available_names: list[str] = []
    missing_names: list[str] = []
    seen_required: set[str] = set()

    for ing in required:
        norm = ing.normalized_name or normalize_ingredient(ing.name)
        if norm in seen_required:
            continue
        seen_required.add(norm)
        if norm in available_normalized:
            available_names.append(ing.name)
        else:
            missing_names.append(ing.name)

    total_required = len(seen_required)
    available_count = len(available_names)
    match_score = round((available_count / total_required) * 100, 1) if total_required else 0.0
    return match_score, available_count, total_required, available_names, missing_names


def get_expiring_fridge_items(db: Session, today: date | None = None) -> tuple[set[str], list[str]]:
    """Return normalized set and display names for saved fridge items expiring within 3 days."""
    ref_day = today or date.today()
    rows = db.query(FridgeIngredient).filter(FridgeIngredient.expires_on.isnot(None)).all()
    expiring_norms: set[str] = set()
    expiring_names: list[str] = []
    for row in rows:
        if row.expires_on is not None and (row.expires_on - ref_day).days <= EXPIRING_SOON_DAYS:
            expiring_norms.add(row.normalized_name)
            expiring_names.append(row.name)
    return expiring_norms, expiring_names


def match_and_rank_recipes(
    db: Session,
    raw_ingredients: list[str],
    vegetarian_only: bool = False,
    max_cooking_time: int | None = None,
    prioritize_expiring: bool = False,
    use_saved_inventory: bool = False,
) -> tuple[list[str], list[MatchedRecipeOut]]:
    """Filter, score, and rank recipes by available required ingredients, match score, and optional expiry priority."""
    effective_raw = list(raw_ingredients)
    if use_saved_inventory and not effective_raw:
        effective_raw = [row.name for row in db.query(FridgeIngredient).all()]

    normalized_input = normalize_ingredient_list(effective_raw)
    available_set = set(normalized_input)
    expiring_norms, _ = get_expiring_fridge_items(db)

    saved_ids = {row[0] for row in db.query(SavedRecipe.recipe_id).all()}

    query = db.query(Recipe).options(selectinload(Recipe.ingredients))
    if vegetarian_only:
        query = query.filter(Recipe.is_vegetarian.is_(True))
    if max_cooking_time is not None:
        query = query.filter(Recipe.cooking_time_minutes <= max_cooking_time)

    recipes = query.all()
    matched: list[MatchedRecipeOut] = []

    for recipe in recipes:
        match_score, available_count, total_required, avail_names, missing_names = score_recipe(
            recipe, available_set
        )
        # When the user provided ingredients, surface recipes with at least 1 match first;
        # if nothing matches at all, still return ranked recipes only if user supplied empty list.
        if available_set and available_count == 0:
            continue

        expiring_used: list[str] = []
        seen_expiring: set[str] = set()
        for ing in recipe.ingredients:
            norm = ing.normalized_name or normalize_ingredient(ing.name)
            if norm in expiring_norms and norm in available_set and norm not in seen_expiring:
                seen_expiring.add(norm)
                expiring_used.append(ing.name)

        matched.append(
            MatchedRecipeOut(
                id=recipe.id,
                slug=recipe.slug,
                title=recipe.title,
                description=recipe.description,
                cuisine=recipe.cuisine,
                meal_category=recipe.meal_category,
                image_url=recipe.image_url,
                cooking_time_minutes=recipe.cooking_time_minutes,
                servings=recipe.servings,
                is_vegetarian=recipe.is_vegetarian,
                is_saved=recipe.id in saved_ids,
                match_score=match_score,
                available_count=available_count,
                total_required=total_required,
                available_ingredients=avail_names,
                missing_ingredients=missing_names,
                expiring_ingredients_used=expiring_used,
                expiring_match_count=len(expiring_used),
            )
        )

    if prioritize_expiring:
        matched.sort(
            key=lambda r: (
                -r.expiring_match_count,
                -r.available_count,
                -r.match_score,
                len(r.missing_ingredients),
                r.cooking_time_minutes,
                r.title.lower(),
            )
        )
    else:
        # Rank primarily by number of available required ingredients (and match percentage),
        # using expiring ingredients as a smart tie-breaker.
        matched.sort(
            key=lambda r: (
                -r.available_count,
                -r.match_score,
                -r.expiring_match_count,
                len(r.missing_ingredients),
                r.cooking_time_minutes,
                r.title.lower(),
            )
        )
    return normalized_input, matched


def generate_shopping_list(
    db: Session,
    available_ingredients: list[str],
    include_saved_fridge: bool = False,
) -> tuple[int, list[ShoppingListItem]]:
    """Aggregate missing ingredients across all scheduled meal plan entries."""
    available_set = set(normalize_ingredient_list(available_ingredients))
    if include_saved_fridge:
        saved_norms = {
            row[0]
            for row in db.query(FridgeIngredient.normalized_name).all()
            if row[0]
        }
        available_set.update(saved_norms)

    entries = (
        db.query(MealPlanEntry)
        .options(selectinload(MealPlanEntry.recipe).selectinload(Recipe.ingredients))
        .all()
    )

    aggregated: dict[str, dict] = defaultdict(
        lambda: {
            "display_name": "",
            "quantities": [],
            "used_in_recipes": [],
            "occurrences": 0,
        }
    )

    for entry in entries:
        recipe = entry.recipe
        if not recipe:
            continue
        for ing in recipe.ingredients:
            norm = ing.normalized_name or normalize_ingredient(ing.name)
            if norm in available_set:
                continue
            bucket = aggregated[norm]
            if not bucket["display_name"]:
                bucket["display_name"] = ing.name
            bucket["quantities"].append(f"{ing.quantity} ({recipe.title})")
            if recipe.title not in bucket["used_in_recipes"]:
                bucket["used_in_recipes"].append(recipe.title)
            bucket["occurrences"] += 1

    items = [
        ShoppingListItem(
            normalized_name=norm,
            display_name=data["display_name"],
            quantities=data["quantities"],
            used_in_recipes=data["used_in_recipes"],
            occurrences=data["occurrences"],
        )
        for norm, data in sorted(aggregated.items(), key=lambda kv: (-kv[1]["occurrences"], kv[1]["display_name"].lower()))
    ]
    return len(entries), items
