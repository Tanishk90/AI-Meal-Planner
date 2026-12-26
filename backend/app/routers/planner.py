from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import FridgeIngredient, MealPlanEntry, Recipe, SavedRecipe
from app.schemas import (
    DAYS_OF_WEEK,
    MEAL_SLOTS,
    MealPlanCreateRequest,
    MealPlanEntryOut,
    ShoppingListRequest,
    ShoppingListResponse,
)
from app.services.ingredient_normalizer import normalize_ingredient_list
from app.services.recipe_matcher import build_recipe_summary, generate_shopping_list

router = APIRouter(prefix="/api", tags=["planner"])


@router.get("/meal-plan", response_model=list[MealPlanEntryOut])
def get_meal_plan(db: Session = Depends(get_db)) -> list[MealPlanEntryOut]:
    entries = (
        db.query(MealPlanEntry)
        .options(selectinload(MealPlanEntry.recipe))
        .all()
    )
    saved_ids = {row[0] for row in db.query(SavedRecipe.recipe_id).all()}

    day_order = {day: i for i, day in enumerate(DAYS_OF_WEEK)}
    slot_order = {slot: i for i, slot in enumerate(MEAL_SLOTS)}
    entries.sort(key=lambda e: (day_order.get(e.day_of_week, 99), slot_order.get(e.meal_slot, 99), e.id))

    return [
        MealPlanEntryOut(
            id=entry.id,
            day_of_week=entry.day_of_week,  # type: ignore[arg-type]
            meal_slot=entry.meal_slot,  # type: ignore[arg-type]
            recipe_id=entry.recipe_id,
            created_at=entry.created_at,
            recipe=build_recipe_summary(entry.recipe, saved_ids),
        )
        for entry in entries
        if entry.recipe is not None
    ]


@router.post("/meal-plan", response_model=MealPlanEntryOut, status_code=status.HTTP_201_CREATED)
def add_to_meal_plan(
    payload: MealPlanCreateRequest,
    db: Session = Depends(get_db),
) -> MealPlanEntryOut:
    recipe = db.query(Recipe).filter(Recipe.id == payload.recipe_id).first()
    if not recipe:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found.")

    # Auto-save recipe if not already saved so it appears in Saved Recipes too
    saved = db.query(SavedRecipe).filter(SavedRecipe.recipe_id == payload.recipe_id).first()
    if not saved:
        db.add(SavedRecipe(recipe_id=payload.recipe_id))

    entry = MealPlanEntry(
        day_of_week=payload.day_of_week,
        meal_slot=payload.meal_slot,
        recipe_id=payload.recipe_id,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    saved_ids = {row[0] for row in db.query(SavedRecipe.recipe_id).all()}
    return MealPlanEntryOut(
        id=entry.id,
        day_of_week=entry.day_of_week,  # type: ignore[arg-type]
        meal_slot=entry.meal_slot,  # type: ignore[arg-type]
        recipe_id=entry.recipe_id,
        created_at=entry.created_at,
        recipe=build_recipe_summary(recipe, saved_ids),
    )


@router.delete("/meal-plan/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_meal_plan_entry(entry_id: int, db: Session = Depends(get_db)) -> None:
    entry = db.query(MealPlanEntry).filter(MealPlanEntry.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meal plan entry not found.")
    db.delete(entry)
    db.commit()


@router.post("/meal-plan/shopping-list", response_model=ShoppingListResponse)
def get_shopping_list(
    payload: ShoppingListRequest,
    db: Session = Depends(get_db),
) -> ShoppingListResponse:
    total_planned, items = generate_shopping_list(
        db=db,
        available_ingredients=payload.available_ingredients,
        include_saved_fridge=payload.include_saved_fridge,
    )
    used_set = set(normalize_ingredient_list(payload.available_ingredients))
    if payload.include_saved_fridge:
        used_set.update(
            row[0] for row in db.query(FridgeIngredient.normalized_name).all() if row[0]
        )
    return ShoppingListResponse(
        total_items=len(items),
        total_planned_meals=total_planned,
        fridge_items_used=len(used_set),
        items=items,
    )
