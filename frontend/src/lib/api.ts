import type {
  DayOfWeek,
  FridgeIngredient,
  FridgeIngredientInput,
  FridgeInventoryResponse,
  HealthResponse,
  MealPlanEntry,
  MealSlot,
  RecipeDetail,
  RecipeMatchResponse,
  RecipeSummary,
  SavedRecipeEntry,
  ScanFridgeResponse,
  ShoppingListResponse,
} from "./types";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
)
  .trim()
  .replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  isNetworkError: boolean;

  constructor(message: string, status = 0, isNetworkError = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.isNetworkError = isNetworkError;
  }
}

function buildUnreachableMessage(): string {
  const isLocal =
    API_BASE_URL.includes("localhost") || API_BASE_URL.includes("127.0.0.1");
  if (isLocal) {
    return `Cannot reach the Fridge to Feast backend at ${API_BASE_URL}. Make sure the local FastAPI server is running (uvicorn app.main:app --reload --port 8000).`;
  }
  return `Cannot reach the Fridge to Feast backend at ${API_BASE_URL}. If deployed on Render free tier, the service may be waking up (wait 30s and retry), or check that FRONTEND_ORIGINS on Render includes this frontend URL.`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const isLocal =
    API_BASE_URL.includes("localhost") || API_BASE_URL.includes("127.0.0.1");
  const method = (init?.method || "GET").toUpperCase();
  const maxAttempts = method === "GET" ? 2 : 1;

  let response: Response | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      response = await fetch(url, init);
      // Retry once if a sleeping Render container returns 502/503/504 on GET
      if (
        attempt < maxAttempts &&
        (response.status === 502 || response.status === 503 || response.status === 504)
      ) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      break;
    } catch {
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      // On remote deployments, fall back to same-origin Next.js proxy if browser CORS blocks direct fetch
      if (!isLocal && typeof window !== "undefined") {
        try {
          const proxyResp = await fetch(`/api/proxy${path}`, init);
          if (proxyResp.status !== 502) {
            response = proxyResp;
            break;
          }
        } catch {
          // Proxy also failed; fall through to unreachable error
        }
      }
      throw new ApiError(buildUnreachableMessage(), 0, true);
    }
  }

  if (!response) {
    throw new ApiError(buildUnreachableMessage(), 0, true);
  }

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}.`;
    try {
      const data = await response.json();
      if (typeof data?.detail === "string") {
        detail = data.detail;
      }
    } catch {
      // Ignore JSON parse failure on non-JSON error responses
    }
    throw new ApiError(detail, response.status, false);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/api/health", { cache: "no-store" });
}

export async function scanFridgePhoto(file: File): Promise<ScanFridgeResponse> {
  const formData = new FormData();
  formData.append("file", file);
  return request<ScanFridgeResponse>("/api/scan-fridge", {
    method: "POST",
    body: formData,
  });
}

export async function getFridgeInventory(): Promise<FridgeInventoryResponse> {
  return request<FridgeInventoryResponse>("/api/fridge-ingredients", {
    cache: "no-store",
  });
}

export async function saveFridgeInventory(
  ingredients: FridgeIngredientInput[]
): Promise<FridgeInventoryResponse> {
  return request<FridgeInventoryResponse>("/api/fridge-ingredients", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ingredients }),
  });
}

export async function patchFridgeIngredient(
  id: number,
  patch: {
    name?: string;
    uncertain?: boolean;
    note?: string | null;
    expires_on?: string | null;
    clear_expiry?: boolean;
  }
): Promise<FridgeIngredient> {
  return request<FridgeIngredient>(`/api/fridge-ingredients/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export async function deleteFridgeIngredient(id: number): Promise<void> {
  return request<void>(`/api/fridge-ingredients/${id}`, {
    method: "DELETE",
  });
}

export async function matchRecipes(params: {
  ingredients: string[];
  vegetarianOnly: boolean;
  maxCookingTime: number | null;
  prioritizeExpiring?: boolean;
  useSavedInventory?: boolean;
}): Promise<RecipeMatchResponse> {
  return request<RecipeMatchResponse>("/api/recipes/match", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ingredients: params.ingredients,
      vegetarian_only: params.vegetarianOnly,
      max_cooking_time: params.maxCookingTime,
      prioritize_expiring: Boolean(params.prioritizeExpiring),
      use_saved_inventory: Boolean(params.useSavedInventory),
    }),
  });
}

export async function listRecipes(params?: {
  vegetarianOnly?: boolean;
  maxCookingTime?: number | null;
}): Promise<RecipeSummary[]> {
  const search = new URLSearchParams();
  if (params?.vegetarianOnly) search.set("vegetarian_only", "true");
  if (params?.maxCookingTime) search.set("max_cooking_time", String(params.maxCookingTime));
  const qs = search.toString();
  return request<RecipeSummary[]>(`/api/recipes${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
  });
}

export async function getRecipeDetail(id: number): Promise<RecipeDetail> {
  return request<RecipeDetail>(`/api/recipes/${id}`, { cache: "no-store" });
}

export async function saveRecipe(id: number): Promise<{ recipe_id: number; is_saved: boolean }> {
  return request(`/api/recipes/${id}/save`, { method: "POST" });
}

export async function unsaveRecipe(id: number): Promise<{ recipe_id: number; is_saved: boolean }> {
  return request(`/api/recipes/${id}/save`, { method: "DELETE" });
}

export async function listSavedRecipes(): Promise<SavedRecipeEntry[]> {
  return request<SavedRecipeEntry[]>("/api/saved-recipes", { cache: "no-store" });
}

export async function getMealPlan(): Promise<MealPlanEntry[]> {
  return request<MealPlanEntry[]>("/api/meal-plan", { cache: "no-store" });
}

export async function addToMealPlan(params: {
  dayOfWeek: DayOfWeek;
  mealSlot: MealSlot;
  recipeId: number;
}): Promise<MealPlanEntry> {
  return request<MealPlanEntry>("/api/meal-plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      day_of_week: params.dayOfWeek,
      meal_slot: params.mealSlot,
      recipe_id: params.recipeId,
    }),
  });
}

export async function deleteMealPlanEntry(entryId: number): Promise<void> {
  return request<void>(`/api/meal-plan/${entryId}`, { method: "DELETE" });
}

export async function getShoppingList(
  availableIngredients: string[],
  includeSavedFridge = false
): Promise<ShoppingListResponse> {
  return request<ShoppingListResponse>("/api/meal-plan/shopping-list", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      available_ingredients: availableIngredients,
      include_saved_fridge: includeSavedFridge,
    }),
  });
}
