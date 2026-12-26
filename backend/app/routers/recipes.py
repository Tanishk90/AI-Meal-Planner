from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Recipe, SavedRecipe
from app.schemas import (
    RecipeDetailOut,
    RecipeMatchRequest,
    RecipeMatchResponse,
    RecipeSummary,
    SavedRecipeOut,
    SaveRecipeResponse,
)
from app.services.recipe_matcher import (
    build_recipe_detail,
    build_recipe_summary,
    get_expiring_fridge_items,
    match_and_rank_recipes,
)

router = APIRouter(prefix="/api", tags=["recipes"])


@router.get("/recipes", response_model=list[RecipeSummary])
def list_recipes(
    vegetarian_only: bool = Query(default=False),
    max_cooking_time: int | None = Query(default=None, ge=1),
    db: Session = Depends(get_db),
) -> list[RecipeSummary]:
    saved_ids = {row[0] for row in db.query(SavedRecipe.recipe_id).all()}
    query = db.query(Recipe)
    if vegetarian_only:
        query = query.filter(Recipe.is_vegetarian.is_(True))
    if max_cooking_time is not None:
        query = query.filter(Recipe.cooking_time_minutes <= max_cooking_time)
    recipes = query.order_by(Recipe.title.asc()).all()
    return [build_recipe_summary(r, saved_ids) for r in recipes]


@router.post("/recipes/match", response_model=RecipeMatchResponse)
def match_recipes(
    payload: RecipeMatchRequest,
    db: Session = Depends(get_db),
) -> RecipeMatchResponse:
    normalized_input, matched = match_and_rank_recipes(
        db=db,
        raw_ingredients=payload.ingredients,
        vegetarian_only=payload.vegetarian_only,
        max_cooking_time=payload.max_cooking_time,
        prioritize_expiring=payload.prioritize_expiring,
        use_saved_inventory=payload.use_saved_inventory,
    )
    _, expiring_names = get_expiring_fridge_items(db)
    return RecipeMatchResponse(
        normalized_input=normalized_input,
        expiring_soon_ingredients=expiring_names,
        total_results=len(matched),
        recipes=matched,
    )


@router.get("/recipes/{recipe_id}", response_model=RecipeDetailOut)
def get_recipe_detail(recipe_id: int, db: Session = Depends(get_db)) -> RecipeDetailOut:
    recipe = (
        db.query(Recipe)
        .options(selectinload(Recipe.ingredients))
        .filter(Recipe.id == recipe_id)
        .first()
    )
    if not recipe:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found.")
    saved_ids = {row[0] for row in db.query(SavedRecipe.recipe_id).filter(SavedRecipe.recipe_id == recipe_id).all()}
    return build_recipe_detail(recipe, saved_ids)


@router.post("/recipes/{recipe_id}/save", response_model=SaveRecipeResponse)
def save_recipe(recipe_id: int, db: Session = Depends(get_db)) -> SaveRecipeResponse:
    recipe = db.query(Recipe).filter(Recipe.id == recipe_id).first()
    if not recipe:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found.")

    existing = db.query(SavedRecipe).filter(SavedRecipe.recipe_id == recipe_id).first()
    if existing:
        return SaveRecipeResponse(recipe_id=recipe_id, is_saved=True, saved_at=existing.saved_at)

    saved = SavedRecipe(recipe_id=recipe_id)
    db.add(saved)
    db.commit()
    db.refresh(saved)
    return SaveRecipeResponse(recipe_id=recipe_id, is_saved=True, saved_at=saved.saved_at)


@router.delete("/recipes/{recipe_id}/save", response_model=SaveRecipeResponse)
def unsave_recipe(recipe_id: int, db: Session = Depends(get_db)) -> SaveRecipeResponse:
    existing = db.query(SavedRecipe).filter(SavedRecipe.recipe_id == recipe_id).first()
    if existing:
        db.delete(existing)
        db.commit()
    return SaveRecipeResponse(recipe_id=recipe_id, is_saved=False, saved_at=None)


@router.get("/saved-recipes", response_model=list[SavedRecipeOut])
def list_saved_recipes(db: Session = Depends(get_db)) -> list[SavedRecipeOut]:
    rows = (
        db.query(SavedRecipe)
        .options(selectinload(SavedRecipe.recipe))
        .order_by(SavedRecipe.saved_at.desc())
        .all()
    )
    saved_ids = {row.recipe_id for row in rows}
    return [
        SavedRecipeOut(
            id=row.id,
            recipe_id=row.recipe_id,
            saved_at=row.saved_at,
            recipe=build_recipe_summary(row.recipe, saved_ids),
        )
        for row in rows
        if row.recipe is not None
    ]
