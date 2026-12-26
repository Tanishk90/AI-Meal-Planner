from datetime import date, datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


DAYS_OF_WEEK = (
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
)
MEAL_SLOTS = ("breakfast", "lunch", "dinner")

DayOfWeek = Literal["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MealSlot = Literal["breakfast", "lunch", "dinner"]


class DetectedIngredient(BaseModel):
    id: str
    name: str
    normalized_name: str
    confidence: Literal["high", "medium", "low"]
    confidence_score: float | None = Field(default=None, ge=0.0, le=1.0)
    uncertain: bool
    note: str | None = None
    expires_on: date | None = None


class ScanFridgeResponse(BaseModel):
    mode: Literal["ai", "demo"]
    provider: str
    is_demo: bool
    notice: str | None = None
    ingredients: list[DetectedIngredient]


class FridgeIngredientItemIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    confidence: Literal["high", "medium", "low"] = "high"
    confidence_score: float | None = Field(default=None, ge=0.0, le=1.0)
    uncertain: bool = False
    note: str | None = Field(default=None, max_length=250)
    expires_on: date | None = None
    source: Literal["ai", "demo", "manual"] = "manual"


class FridgeInventorySaveRequest(BaseModel):
    ingredients: list[FridgeIngredientItemIn] = Field(default_factory=list)


class FridgeIngredientPatchRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    uncertain: bool | None = None
    note: str | None = Field(default=None, max_length=250)
    expires_on: date | None = None
    clear_expiry: bool = False


class FridgeIngredientOut(BaseModel):
    id: int
    name: str
    normalized_name: str
    confidence: Literal["high", "medium", "low"]
    confidence_score: float | None = None
    uncertain: bool
    note: str | None = None
    expires_on: date | None = None
    days_until_expiry: int | None = None
    is_expiring_soon: bool = False
    source: str
    created_at: datetime
    updated_at: datetime


class FridgeInventoryResponse(BaseModel):
    total_items: int
    needs_review_count: int
    expiring_soon_count: int
    items: list[FridgeIngredientOut]


class RecipeIngredientOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    normalized_name: str
    quantity: str
    is_required: bool


class RecipeSummary(BaseModel):
    id: int
    slug: str
    title: str
    description: str
    cuisine: str
    meal_category: str
    image_url: str
    cooking_time_minutes: int
    servings: int
    is_vegetarian: bool
    is_saved: bool = False


class MatchedRecipeOut(RecipeSummary):
    match_score: float
    available_count: int
    total_required: int
    available_ingredients: list[str]
    missing_ingredients: list[str]
    expiring_ingredients_used: list[str] = Field(default_factory=list)
    expiring_match_count: int = 0


class RecipeDetailOut(RecipeSummary):
    ingredients: list[RecipeIngredientOut]
    instructions: list[str]


class RecipeMatchRequest(BaseModel):
    ingredients: list[str] = Field(default_factory=list)
    vegetarian_only: bool = False
    max_cooking_time: int | None = Field(default=None, ge=1)
    prioritize_expiring: bool = False
    use_saved_inventory: bool = False


class RecipeMatchResponse(BaseModel):
    normalized_input: list[str]
    expiring_soon_ingredients: list[str] = Field(default_factory=list)
    total_results: int
    recipes: list[MatchedRecipeOut]


class SaveRecipeResponse(BaseModel):
    recipe_id: int
    is_saved: bool
    saved_at: datetime | None = None


class SavedRecipeOut(BaseModel):
    id: int
    recipe_id: int
    saved_at: datetime
    recipe: RecipeSummary


class MealPlanCreateRequest(BaseModel):
    day_of_week: DayOfWeek
    meal_slot: MealSlot
    recipe_id: int


class MealPlanEntryOut(BaseModel):
    id: int
    day_of_week: DayOfWeek
    meal_slot: MealSlot
    recipe_id: int
    created_at: datetime
    recipe: RecipeSummary


class ShoppingListRequest(BaseModel):
    available_ingredients: list[str] = Field(default_factory=list)
    include_saved_fridge: bool = False


class ShoppingListItem(BaseModel):
    normalized_name: str
    display_name: str
    quantities: list[str]
    used_in_recipes: list[str]
    occurrences: int


class ShoppingListResponse(BaseModel):
    total_items: int
    total_planned_meals: int
    fridge_items_used: int = 0
    items: list[ShoppingListItem]
