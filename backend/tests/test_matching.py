from app.models import Recipe
from app.seed_data import SEED_RECIPES
from app.services.ingredient_normalizer import normalize_ingredient, normalize_ingredient_list
from app.services.recipe_matcher import generate_shopping_list, match_and_rank_recipes, score_recipe


def test_seed_recipe_count_in_required_range():
    assert 30 <= len(SEED_RECIPES) <= 50


def test_ingredient_normalization_handles_plurals_descriptors_and_synonyms():
    assert normalize_ingredient("Fresh Red Onions") == "onion"
    assert normalize_ingredient("Cherry Tomatoes") == "tomato"
    assert normalize_ingredient("Coriander Leaves") == "cilantro"
    assert normalize_ingredient("Dhania") == "cilantro"
    assert normalize_ingredient("Curd") == "yogurt"
    assert normalize_ingredient("Dahi") == "yogurt"
    assert normalize_ingredient("Green Capsicum") == "bell pepper"
    assert normalize_ingredient("Indian Cottage Cheese") == "paneer"
    assert normalize_ingredient("Chopped Baby Spinach") == "spinach"
    assert normalize_ingredient("Large Brown Eggs") == "egg"
    assert normalize_ingredient("Garbanzo Beans") == "chickpea"

    deduped = normalize_ingredient_list(["Tomatoes", "fresh tomato", "Red Onion", "onions"])
    assert deduped == ["tomato", "onion"]


def test_match_score_formula_exact_calculation(db_session):
    # Yogurt Berry Parfait has 4 ingredients: yogurt (req), berry (req), oats (req), honey (opt)
    parfait = db_session.query(Recipe).filter(Recipe.slug == "yogurt-berry-parfait").first()
    assert parfait is not None

    # 2 of 3 required ingredients available -> 66.7%
    score, available_count, total_required, avail_names, missing_names = score_recipe(
        parfait, {"yogurt", "oats"}
    )
    assert total_required == 3
    assert available_count == 2
    assert score == 66.7
    assert avail_names == ["Yogurt", "Oats"]
    assert missing_names == ["Berry"]

    # 3 of 3 required ingredients available -> 100.0%
    score_full, avail_full, total_full, _, missing_full = score_recipe(
        parfait, {"yogurt", "oats", "berry"}
    )
    assert avail_full == 3
    assert total_full == 3
    assert score_full == 100.0
    assert missing_full == []


def test_recipe_ranking_orders_by_available_ingredients_and_score(db_session):
    # Supply exact ingredients for Paneer Bhurji (paneer, onion, tomato, turmeric, cumin, oil)
    # plus spinach & garlic; Paneer Bhurji (6/6 required = 100%) should rank above partial matches.
    _, ranked = match_and_rank_recipes(
        db_session,
        ["Cottage Cheese", "Red Onions", "Tomatoes", "Turmeric Powder", "Jeera", "Cooking Oil"],
    )
    assert len(ranked) > 0
    top = ranked[0]
    assert top.slug == "paneer-bhurji"
    assert top.match_score == 100.0
    assert top.available_count == 6
    assert top.missing_ingredients == []

    # Verify monotonic ranking: available_count desc, then match_score desc
    for earlier, later in zip(ranked, ranked[1:]):
        assert (earlier.available_count, earlier.match_score) >= (
            later.available_count,
            later.match_score,
        )


def test_vegetarian_and_cooking_time_filters(db_session):
    _, veg_quick = match_and_rank_recipes(
        db_session,
        ["Egg", "Onion", "Tomato", "Bread", "Cheese", "Butter"],
        vegetarian_only=True,
        max_cooking_time=15,
    )
    assert len(veg_quick) > 0
    assert all(r.is_vegetarian for r in veg_quick)
    assert all(r.cooking_time_minutes <= 15 for r in veg_quick)


def test_shopping_list_excludes_available_fridge_items(db_session):
    from app.models import MealPlanEntry

    parfait = db_session.query(Recipe).filter(Recipe.slug == "yogurt-berry-parfait").first()
    toast = db_session.query(Recipe).filter(Recipe.slug == "grilled-cheese-tomato").first()
    assert parfait and toast

    db_session.add(MealPlanEntry(day_of_week="Monday", meal_slot="breakfast", recipe_id=parfait.id))
    db_session.add(MealPlanEntry(day_of_week="Monday", meal_slot="lunch", recipe_id=toast.id))
    db_session.commit()

    # User already has yogurt and bread (via synonym "sourdough bread")
    planned_count, items = generate_shopping_list(db_session, ["Curd", "Sourdough Bread"])
    assert planned_count == 2
    norms = {item.normalized_name for item in items}
    assert "yogurt" not in norms
    assert "bread" not in norms
    assert "berry" in norms
    assert "cheese" in norms
