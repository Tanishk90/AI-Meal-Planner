export type ConfidenceLevel = "high" | "medium" | "low";

export interface DetectedIngredient {
  id: string;
  name: string;
  normalized_name: string;
  confidence: ConfidenceLevel;
  confidence_score?: number | null;
  uncertain: boolean;
  note?: string | null;
  expires_on?: string | null;
}

export interface FridgeIngredientInput {
  name: string;
  confidence: ConfidenceLevel;
  confidence_score?: number | null;
  uncertain: boolean;
  note?: string | null;
  expires_on?: string | null;
  source: "ai" | "demo" | "manual";
}

export interface FridgeIngredient {
  id: number;
  name: string;
  normalized_name: string;
  confidence: ConfidenceLevel;
  confidence_score?: number | null;
  uncertain: boolean;
  note?: string | null;
  expires_on?: string | null;
  days_until_expiry?: number | null;
  is_expiring_soon: boolean;
  source: string;
  created_at: string;
  updated_at: string;
}

export interface FridgeInventoryResponse {
  total_items: number;
  needs_review_count: number;
  expiring_soon_count: number;
  items: FridgeIngredient[];
}

export interface ScanFridgeResponse {
  mode: "ai" | "demo";
  provider: string;
  is_demo: boolean;
  notice?: string | null;
  ingredients: DetectedIngredient[];
}

export interface RecipeSummary {
  id: number;
  slug: string;
  title: string;
  description: string;
  cuisine: string;
  meal_category: string;
  image_url: string;
  cooking_time_minutes: number;
  servings: number;
  is_vegetarian: boolean;
  is_saved: boolean;
}

export interface MatchedRecipe extends RecipeSummary {
  match_score: number;
  available_count: number;
  total_required: number;
  available_ingredients: string[];
  missing_ingredients: string[];
  expiring_ingredients_used?: string[];
  expiring_match_count?: number;
}

export interface RecipeIngredient {
  id: number;
  name: string;
  normalized_name: string;
  quantity: string;
  is_required: boolean;
}

export interface RecipeDetail extends RecipeSummary {
  ingredients: RecipeIngredient[];
  instructions: string[];
}

export interface RecipeMatchResponse {
  normalized_input: string[];
  expiring_soon_ingredients?: string[];
  total_results: number;
  recipes: MatchedRecipe[];
}

export interface SavedRecipeEntry {
  id: number;
  recipe_id: number;
  saved_at: string;
  recipe: RecipeSummary;
}

export type DayOfWeek =
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday"
  | "Sunday";

export type MealSlot = "breakfast" | "lunch" | "dinner";

export interface MealPlanEntry {
  id: number;
  day_of_week: DayOfWeek;
  meal_slot: MealSlot;
  recipe_id: number;
  created_at: string;
  recipe: RecipeSummary;
}

export interface ShoppingListItem {
  normalized_name: string;
  display_name: string;
  quantities: string[];
  used_in_recipes: string[];
  occurrences: number;
}

export interface ShoppingListResponse {
  total_items: number;
  total_planned_meals: number;
  fridge_items_used?: number;
  items: ShoppingListItem[];
}

export interface HealthResponse {
  status: string;
  ai_configured: boolean;
  mode: "ai" | "demo";
}
