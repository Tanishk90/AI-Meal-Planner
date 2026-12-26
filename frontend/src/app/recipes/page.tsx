"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { SlidersHorizontal, Sparkles, UtensilsCrossed } from "lucide-react";
import { useFridge } from "@/components/FridgeContext";
import { RecipeCard } from "@/components/RecipeCard";
import { ErrorBanner, LoadingState } from "@/components/StatusBanner";
import {
  ApiError,
  listRecipes,
  matchRecipes,
  saveRecipe,
  unsaveRecipe,
} from "@/lib/api";
import type { MatchedRecipe, RecipeSummary } from "@/lib/types";

const TIME_OPTIONS: { label: string; value: number | null }[] = [
  { label: "Any time", value: null },
  { label: "Under 15 min", value: 15 },
  { label: "Under 20 min", value: 20 },
  { label: "Under 30 min", value: 30 },
  { label: "Under 45 min", value: 45 },
];

export default function RecipesPage() {
  const { confirmedIngredients, ingredients } = useFridge();
  const activeIngredients = useMemo(
    () =>
      confirmedIngredients.length > 0
        ? confirmedIngredients
        : ingredients.map((i) => i.name.trim()).filter(Boolean),
    [confirmedIngredients, ingredients]
  );

  const [vegetarianOnly, setVegetarianOnly] = useState(false);
  const [maxTime, setMaxTime] = useState<number | null>(null);
  const [matchedRecipes, setMatchedRecipes] = useState<MatchedRecipe[] | null>(null);
  const [allRecipes, setAllRecipes] = useState<RecipeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; isNetwork: boolean } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const fetchRecipes = useCallback(async () => {
    if (activeIngredients.length > 0) {
      const res = await matchRecipes({
        ingredients: activeIngredients,
        vegetarianOnly,
        maxCookingTime: maxTime,
      });
      return { matched: res.recipes, all: [] as RecipeSummary[] };
    }
    const res = await listRecipes({
      vegetarianOnly,
      maxCookingTime: maxTime,
    });
    return { matched: null, all: res };
  }, [activeIngredients, vegetarianOnly, maxTime]);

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
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isNetwork: err.isNetworkError });
      }
    }
  };

  const displayedRecipes = matchedRecipes ?? allRecipes;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1F2924] sm:text-3xl">
            {matchedRecipes ? "Recommended Meals for Your Fridge" : "All Seeded Recipes"}
          </h1>
          <p className="mt-1 text-sm text-[#5C6460]">
            {matchedRecipes
              ? "Ranked by how many required ingredients you already have on hand."
              : "Scan a fridge photo or add ingredients to rank recipes by match percentage."}
          </p>
        </div>

        <Link
          href="/review"
          className="inline-flex items-center gap-2 rounded-xl border border-[#D6CBB8] bg-white px-4 py-2.5 text-sm font-semibold text-[#1F2924] hover:bg-[#F3ECE1]"
        >
          <Sparkles className="h-4 w-4 text-[#2D6A4F]" />
          {activeIngredients.length > 0 ? "Edit ingredients" : "Add fridge ingredients"}
        </Link>
      </div>

      {/* Confirmed ingredients strip */}
      {activeIngredients.length > 0 && (
        <div className="rounded-2xl border border-[#E5DCCD] bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#5C6460]">
            Matching against {activeIngredients.length} fridge ingredients
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {activeIngredients.map((item) => (
              <span
                key={item}
                className="rounded-full bg-[#E8F3EC] px-3 py-1 text-xs font-semibold text-[#1B4332]"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5DCCD] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1F2924]">
            <SlidersHorizontal className="h-4 w-4 text-[#2D6A4F]" />
            Filters
          </span>

          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#37423C]">
            <input
              type="checkbox"
              checked={vegetarianOnly}
              onChange={(e) => {
                setLoading(true);
                setVegetarianOnly(e.target.checked);
              }}
              className="h-4 w-4 rounded border-[#D6CBB8] text-[#2D6A4F] accent-[#2D6A4F]"
            />
            Vegetarian only
          </label>

          <div className="flex items-center gap-2 text-sm">
            <label htmlFor="max-time" className="font-medium text-[#37423C]">
              Max cooking time:
            </label>
            <select
              id="max-time"
              value={maxTime ?? ""}
              onChange={(e) => {
                setLoading(true);
                setMaxTime(e.target.value ? Number(e.target.value) : null);
              }}
              className="rounded-xl border border-[#D6CBB8] bg-[#FAF6F0] px-3 py-1.5 text-sm font-medium text-[#1F2924] focus:border-[#2D6A4F] focus:outline-none"
            >
              {TIME_OPTIONS.map((opt) => (
                <option key={opt.label} value={opt.value ?? ""}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <span className="text-xs font-semibold text-[#5C6460]">
          Showing {displayedRecipes.length} {displayedRecipes.length === 1 ? "recipe" : "recipes"}
        </span>
      </div>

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
      ) : displayedRecipes.length === 0 ? (
        <div className="rounded-2xl border border-[#E5DCCD] bg-white px-6 py-12 text-center shadow-sm">
          <UtensilsCrossed className="mx-auto h-10 w-10 text-[#8A8379]" />
          <h2 className="mt-3 text-lg font-bold text-[#1F2924]">
            No matching recipes for these filters
          </h2>
          <p className="mt-1 text-sm text-[#5C6460]">
            Try increasing the maximum cooking time, turning off the vegetarian filter, or adding a
            few pantry staples like onion, tomato, or oil.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setVegetarianOnly(false);
                setMaxTime(null);
              }}
              className="rounded-xl border border-[#D6CBB8] bg-white px-4 py-2 text-sm font-semibold text-[#1F2924] hover:bg-[#F3ECE1]"
            >
              Reset filters
            </button>
            <Link
              href="/review"
              className="rounded-xl bg-[#2D6A4F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1B4332]"
            >
              Edit ingredients
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {displayedRecipes.map((recipe) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              onToggleSave={handleToggleSave}
            />
          ))}
        </div>
      )}
    </div>
  );
}
