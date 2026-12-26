"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  Clock,
  LayoutGrid,
  Leaf,
  List,
  Sparkles,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { useFridge } from "@/components/FridgeContext";
import { RecipeCard } from "@/components/RecipeCard";
import { ErrorBanner, LoadingState } from "@/components/StatusBanner";
import {
  addToMealPlan,
  ApiError,
  listRecipes,
  matchRecipes,
  saveRecipe,
  unsaveRecipe,
} from "@/lib/api";
import type { MatchedRecipe, RecipeSummary } from "@/lib/types";

type CategoryTab = "All" | "Breakfast" | "Lunch/Dinner" | "Indian";

const TIME_OPTIONS: { label: string; value: number | null }[] = [
  { label: "Any time", value: null },
  { label: "Under 15 min", value: 15 },
  { label: "Under 20 min", value: 20 },
  { label: "Under 30 min", value: 30 },
  { label: "Under 45 min", value: 45 },
];

function isMatchedRecipe(r: MatchedRecipe | RecipeSummary): r is MatchedRecipe {
  return "match_score" in r;
}

export default function RecipesPage() {
  const {
    confirmedIngredients,
    ingredients,
    inventoryItems,
    expiringSoonCount,
    searchQuery,
    bumpPlannerVersion,
  } = useFridge();
  const activeIngredients = useMemo(
    () =>
      confirmedIngredients.length > 0
        ? confirmedIngredients
        : ingredients.map((i) => i.name.trim()).filter(Boolean),
    [confirmedIngredients, ingredients]
  );
  const expiringItems = useMemo(
    () => inventoryItems.filter((item) => item.is_expiring_soon),
    [inventoryItems]
  );

  const [categoryTab, setCategoryTab] = useState<CategoryTab>("All");
  const [vegetarianOnly, setVegetarianOnly] = useState(false);
  const [maxTime, setMaxTime] = useState<number | null>(null);
  const [prioritizeExpiring, setPrioritizeExpiring] = useState(false);
  const [layoutMode, setLayoutMode] = useState<"list" | "grid">("list");
  const [matchedRecipes, setMatchedRecipes] = useState<MatchedRecipe[] | null>(null);
  const [allRecipes, setAllRecipes] = useState<RecipeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; isNetwork: boolean } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [recentlyPlannedId, setRecentlyPlannedId] = useState<number | null>(null);

  const fetchRecipes = useCallback(async () => {
    if (activeIngredients.length > 0) {
      const res = await matchRecipes({
        ingredients: activeIngredients,
        vegetarianOnly,
        maxCookingTime: maxTime,
        prioritizeExpiring,
      });
      return { matched: res.recipes, all: [] as RecipeSummary[] };
    }
    const res = await listRecipes({
      vegetarianOnly,
      maxCookingTime: maxTime,
    });
    return { matched: null, all: res };
  }, [activeIngredients, vegetarianOnly, maxTime, prioritizeExpiring]);

  useEffect(() => {
    let cancelled = false;
    fetchRecipes()
      .then(({ matched, all }) => {
        if (cancelled) return;
        setMatchedRecipes(matched);
        setAllRecipes(all);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError) {
          setError({ message: err.message, isNetwork: err.isNetworkError });
        } else {
          setError({ message: "Failed to load recipes.", isNetwork: false });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchRecipes, reloadTick]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  };

  const handleToggleSave = async (recipe: RecipeSummary) => {
    try {
      const res = recipe.is_saved
        ? await unsaveRecipe(recipe.id)
        : await saveRecipe(recipe.id);

      setMatchedRecipes((prev) =>
        prev
          ? prev.map((r) => (r.id === recipe.id ? { ...r, is_saved: res.is_saved } : r))
          : null
      );
      setAllRecipes((prev) =>
        prev.map((r) => (r.id === recipe.id ? { ...r, is_saved: res.is_saved } : r))
      );
      bumpPlannerVersion();
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isNetwork: err.isNetworkError });
      }
    }
  };

  const handleQuickPlan = async (recipe: RecipeSummary) => {
    try {
      await addToMealPlan({
        dayOfWeek: "Monday",
        mealSlot: recipe.meal_category === "Breakfast" ? "breakfast" : "dinner",
        recipeId: recipe.id,
      });
      setRecentlyPlannedId(recipe.id);
      setMatchedRecipes((prev) =>
        prev ? prev.map((r) => (r.id === recipe.id ? { ...r, is_saved: true } : r)) : null
      );
      setAllRecipes((prev) =>
        prev.map((r) => (r.id === recipe.id ? { ...r, is_saved: true } : r))
      );
      bumpPlannerVersion();
      setTimeout(() => setRecentlyPlannedId((cur) => (cur === recipe.id ? null : cur)), 1800);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isNetwork: err.isNetworkError });
      }
    }
  };

  const displayedRecipes = useMemo(() => {
    const raw = matchedRecipes ?? allRecipes;
    const q = searchQuery.trim().toLowerCase();
    return raw.filter((r) => {
      if (categoryTab === "Breakfast" && r.meal_category !== "Breakfast") return false;
      if (categoryTab === "Lunch/Dinner" && r.meal_category !== "Lunch/Dinner") return false;
      if (categoryTab === "Indian" && r.cuisine !== "Indian") return false;
      if (q) {
        const hay = `${r.title} ${r.cuisine} ${r.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [matchedRecipes, allRecipes, categoryTab, searchQuery]);

  const featuredRecipe = displayedRecipes[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Expiring soon strip */}
      {expiringItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F9B572] bg-[#FFF8EB] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 font-semibold text-[#8A4B08]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Expiring soon: {expiringItems.map((i) => i.name).join(", ")}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setPrioritizeExpiring((prev) => !prev);
            }}
            className={`rounded-xl px-3 py-1.5 font-bold transition ${
              prioritizeExpiring
                ? "bg-[#2D6A4F] text-white"
                : "bg-[#C2EB74] text-[#1E241E] hover:bg-[#B2DF5C]"
            }`}
          >
            {prioritizeExpiring ? "Prioritizing expiring ✓" : "Prioritize expiring"}
          </button>
        </div>
      )}

      {/* Fridge ingredient chips */}
      {activeIngredients.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAE6DC] bg-[#F8F5EE] p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-bold uppercase tracking-wide text-[#5C6460]">
              Fridge ({activeIngredients.length}):
            </span>
            {activeIngredients.map((item) => (
              <span
                key={item}
                className="rounded-full bg-[#EAF5DF] px-3 py-1 text-xs font-semibold text-[#1B4332]"
              >
                {item}
              </span>
            ))}
          </div>

          <Link
            href="/review"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DED8C8] bg-white px-3 py-1.5 text-xs font-bold text-[#1E241E] hover:bg-[#EFECE3]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#2D6A4F]" />
            Edit ingredients
          </Link>
        </div>
      )}

      {error && (
        <ErrorBanner
          title={error.isNetwork ? "Cannot reach backend API" : "Could not load recipes"}
          message={error.message}
          isNetworkError={error.isNetwork}
          onRetry={handleRetry}
        />
      )}

      {loading ? (
        <LoadingState message="Finding the best recipes for your ingredients..." />
      ) : (
        <>
          {/* Featured Best Match (Nutrigo Featured Menu style) */}
          {featuredRecipe && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#1E241E]">
                  {isMatchedRecipe(featuredRecipe) ? "Featured Best Match" : "Featured Recipe"}
                </h2>
                <Link
                  href={`/recipes/${featuredRecipe.id}`}
                  className="text-xs font-semibold text-[#2D6A4F] hover:underline"
                >
                  View full instructions →
                </Link>
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                <div className="grid gap-5 rounded-3xl border border-[#EAE6DC] bg-[#F8F5EE] p-4 sm:p-5 lg:col-span-9 md:grid-cols-12">
                  <Link
                    href={`/recipes/${featuredRecipe.id}`}
                    className="block self-center overflow-hidden rounded-2xl bg-[#EFECE3] aspect-[16/10] md:col-span-5"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={featuredRecipe.image_url}
                      alt={featuredRecipe.title}
                      className="h-full w-full object-cover"
                    />
                  </Link>

                  <div className="flex flex-col justify-between space-y-3 md:col-span-7">
                    <div>
                      <Link
                        href={`/recipes/${featuredRecipe.id}`}
                        className="text-xl font-extrabold text-[#1E241E] hover:text-[#2D6A4F]"
                      >
                        {featuredRecipe.title}
                      </Link>

                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="rounded-lg bg-[#FDE28A] px-2.5 py-0.5 text-[#4A3604]">
                          {featuredRecipe.meal_category}
                        </span>
                        <span className="rounded-lg bg-[#EAF5DF] px-2.5 py-0.5 text-[#1B4332]">
                          {featuredRecipe.cuisine}
                        </span>
                        {featuredRecipe.is_vegetarian && (
                          <span className="inline-flex items-center gap-1 text-[#2D6A4F]">
                            <Leaf className="h-3.5 w-3.5" />
                            Vegetarian
                          </span>
                        )}
                      </div>

                      <p className="mt-2.5 text-xs leading-relaxed text-[#5C6460]">
                        {featuredRecipe.description}
                      </p>

                      {isMatchedRecipe(featuredRecipe) &&
                        (featuredRecipe.expiring_match_count ?? 0) > 0 && (
                          <p className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#FFF3DB] px-2.5 py-1 text-xs font-bold text-[#8A4B08]">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            Uses expiring: {featuredRecipe.expiring_ingredients_used?.join(", ")}
                          </p>
                        )}

                      {isMatchedRecipe(featuredRecipe) && (
                        <p className="mt-2 text-xs text-[#37423C]">
                          {featuredRecipe.missing_ingredients.length === 0 ? (
                            <span className="font-bold text-[#2D6A4F]">
                              Every required ingredient is ready in your fridge!
                            </span>
                          ) : (
                            <>
                              <span className="font-bold">Missing:</span>{" "}
                              {featuredRecipe.missing_ingredients.join(", ")}
                            </>
                          )}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleQuickPlan(featuredRecipe)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#C2EB74] px-4 py-2.5 text-sm font-bold text-[#1E241E] transition hover:bg-[#B2DF5C]"
                      >
                        {recentlyPlannedId === featuredRecipe.id ? (
                          <Check className="h-4 w-4" />
                        ) : null}
                        {recentlyPlannedId === featuredRecipe.id
                          ? "Added to Meal Plan"
                          : "Add to Meal Plan"}
                      </button>
                      <Link
                        href={`/recipes/${featuredRecipe.id}`}
                        className="rounded-xl border border-[#DED8C8] bg-white px-4 py-2.5 text-xs font-bold text-[#1E241E] hover:bg-[#EFECE3]"
                      >
                        Open Recipe
                      </Link>
                    </div>
                  </div>
                </div>

                {/* 4 Colored Metric Tiles */}
                <div className="grid grid-cols-2 gap-2.5 lg:col-span-3 lg:grid-cols-1">
                  <div className="flex items-center gap-3 rounded-2xl bg-[#C2EB74] px-4 py-3 text-[#1E241E]">
                    <Sparkles className="h-5 w-5 shrink-0 text-[#1B4332]" />
                    <div>
                      <p className="text-[11px] font-semibold opacity-80">Match Score</p>
                      <p className="text-base font-extrabold">
                        {isMatchedRecipe(featuredRecipe)
                          ? `${Math.round(featuredRecipe.match_score)}%`
                          : "All Menu"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl bg-[#FDE28A] px-4 py-3 text-[#3A2B04]">
                    <Clock className="h-5 w-5 shrink-0 text-[#7C5A05]" />
                    <div>
                      <p className="text-[11px] font-semibold opacity-80">Cook Time</p>
                      <p className="text-base font-extrabold">
                        {featuredRecipe.cooking_time_minutes} min
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl bg-[#F9B572] px-4 py-3 text-[#3B2106]">
                    <Users className="h-5 w-5 shrink-0 text-[#7C3A06]" />
                    <div>
                      <p className="text-[11px] font-semibold opacity-80">Servings</p>
                      <p className="text-base font-extrabold">{featuredRecipe.servings} people</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl border border-[#EAE6DC] bg-[#F1F3F5] px-4 py-3 text-[#1E241E]">
                    <UtensilsCrossed className="h-5 w-5 shrink-0 text-[#2D6A4F]" />
                    <div>
                      <p className="text-[11px] font-semibold text-[#5C6460]">Required Ready</p>
                      <p className="text-base font-extrabold">
                        {isMatchedRecipe(featuredRecipe)
                          ? `${featuredRecipe.available_count}/${featuredRecipe.total_required}`
                          : featuredRecipe.cuisine}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Filter Bar & Category Tabs */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(["All", "Breakfast", "Lunch/Dinner", "Indian"] as CategoryTab[]).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setCategoryTab(tab)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                      categoryTab === tab
                        ? "bg-[#C2EB74] text-[#1E241E]"
                        : "text-[#636B65] hover:bg-[#F4F1E8]"
                    }`}
                  >
                    {tab === "Indian" ? "Indian Meals" : tab}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {expiringSoonCount > 0 && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#F9B572] bg-[#FFF8EB] px-3 py-1.5 text-xs font-bold text-[#8A4B08]">
                    <input
                      type="checkbox"
                      checked={prioritizeExpiring}
                      onChange={(e) => {
                        setLoading(true);
                        setPrioritizeExpiring(e.target.checked);
                      }}
                      className="h-3.5 w-3.5 rounded accent-[#8A4B08]"
                    />
                    Use expiring first
                  </label>
                )}

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5E0D3] bg-[#F8F5EE] px-3 py-1.5 text-xs font-semibold text-[#37423C]">
                  <input
                    type="checkbox"
                    checked={vegetarianOnly}
                    onChange={(e) => {
                      setLoading(true);
                      setVegetarianOnly(e.target.checked);
                    }}
                    className="h-3.5 w-3.5 rounded accent-[#2D6A4F]"
                  />
                  Vegetarian only
                </label>

                <select
                  aria-label="Max cooking time"
                  value={maxTime ?? ""}
                  onChange={(e) => {
                    setLoading(true);
                    setMaxTime(e.target.value ? Number(e.target.value) : null);
                  }}
                  className="rounded-xl border border-[#E5E0D3] bg-[#F8F5EE] px-3 py-1.5 text-xs font-semibold text-[#1E241E]"
                >
                  {TIME_OPTIONS.map((opt) => (
                    <option key={opt.label} value={opt.value ?? ""}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <div className="flex items-center rounded-xl border border-[#E5E0D3] bg-[#F8F5EE] p-0.5">
                  <button
                    type="button"
                    onClick={() => setLayoutMode("grid")}
                    aria-label="Grid view"
                    className={`rounded-lg p-1.5 ${
                      layoutMode === "grid" ? "bg-[#C2EB74] text-[#1E241E]" : "text-[#636B65]"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayoutMode("list")}
                    aria-label="List view"
                    className={`rounded-lg p-1.5 ${
                      layoutMode === "list" ? "bg-[#C2EB74] text-[#1E241E]" : "text-[#636B65]"
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                </div>

                <span className="text-xs font-semibold text-[#636B65]">
                  {displayedRecipes.length} recipes
                </span>
              </div>
            </div>

            {displayedRecipes.length === 0 ? (
              <div className="rounded-2xl border border-[#EAE6DC] bg-[#F8F5EE] px-6 py-12 text-center">
                <UtensilsCrossed className="mx-auto h-10 w-10 text-[#8A8379]" />
                <h2 className="mt-3 text-lg font-bold text-[#1E241E]">
                  No matching recipes for these filters
                </h2>
                <p className="mt-1 text-sm text-[#636B65]">
                  Try increasing the maximum cooking time, turning off the vegetarian filter, or
                  adding staples like onion, tomato, or oil.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setLoading(true);
                      setVegetarianOnly(false);
                      setMaxTime(null);
                      setCategoryTab("All");
                    }}
                    className="rounded-xl border border-[#DED8C8] bg-white px-4 py-2 text-xs font-bold text-[#1E241E] hover:bg-[#EFECE3]"
                  >
                    Reset filters
                  </button>
                  <Link
                    href="/review"
                    className="rounded-xl bg-[#C2EB74] px-4 py-2 text-xs font-bold text-[#1E241E] hover:bg-[#B2DF5C]"
                  >
                    Edit ingredients
                  </Link>
                </div>
              </div>
            ) : layoutMode === "grid" ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {displayedRecipes.map((recipe) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    layout="grid"
                    onToggleSave={handleToggleSave}
                    onQuickPlan={handleQuickPlan}
                    recentlyPlanned={recentlyPlannedId === recipe.id}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {displayedRecipes.map((recipe) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    layout="list"
                    onToggleSave={handleToggleSave}
                    onQuickPlan={handleQuickPlan}
                    recentlyPlanned={recentlyPlannedId === recipe.id}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
