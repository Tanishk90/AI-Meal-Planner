"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Leaf,
  Users,
} from "lucide-react";
import { useFridge } from "@/components/FridgeContext";
import { ErrorBanner, LoadingState } from "@/components/StatusBanner";
import {
  addToMealPlan,
  ApiError,
  getRecipeDetail,
  saveRecipe,
  unsaveRecipe,
} from "@/lib/api";
import type { DayOfWeek, MealSlot, RecipeDetail } from "@/lib/types";

const DAYS: DayOfWeek[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const SLOTS: { label: string; value: MealSlot }[] = [
  { label: "Breakfast", value: "breakfast" },
  { label: "Lunch", value: "lunch" },
  { label: "Dinner", value: "dinner" },
];

function RecipeDetailContent() {
  const params = useParams<{ id: string }>();
  const recipeId = Number(params.id);
  const isValidId = Number.isFinite(recipeId);
  const { confirmedIngredients, ingredients, inventoryItems, bumpPlannerVersion } = useFridge();

  const availableNormalized = useMemo(() => {
    const keys = new Set<string>();
    for (const name of confirmedIngredients) {
      keys.add(name.toLowerCase().trim());
    }
    for (const ing of ingredients) {
      keys.add(ing.name.toLowerCase().trim());
      if (ing.normalized_name) keys.add(ing.normalized_name.toLowerCase().trim());
    }
    for (const item of inventoryItems) {
      keys.add(item.name.toLowerCase().trim());
      keys.add(item.normalized_name.toLowerCase().trim());
    }
    return keys;
  }, [confirmedIngredients, ingredients, inventoryItems]);

  const expiringNormalized = useMemo(
    () =>
      new Set(
        inventoryItems
          .filter((item) => item.is_expiring_soon)
          .map((item) => item.normalized_name.toLowerCase().trim())
      ),
    [inventoryItems]
  );

  const [recipe, setRecipe] = useState<RecipeDetail | null>(null);
  const [loading, setLoading] = useState(isValidId);
  const [error, setError] = useState<{ message: string; isNetwork: boolean } | null>(
    isValidId ? null : { message: "Invalid recipe ID.", isNetwork: false }
  );

  const [selectedDay, setSelectedDay] = useState<DayOfWeek>("Monday");
  const [selectedSlot, setSelectedSlot] = useState<MealSlot>("dinner");
  const [saving, setSaving] = useState(false);
  const [addingPlan, setAddingPlan] = useState(false);
  const [planSuccess, setPlanSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!isValidId) return;

    let cancelled = false;
    getRecipeDetail(recipeId)
      .then((data) => {
        if (!cancelled) {
          setRecipe(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          if (err instanceof ApiError) {
            setError({ message: err.message, isNetwork: err.isNetworkError });
          } else {
            setError({ message: "Could not load recipe details.", isNetwork: false });
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isValidId, recipeId]);

  const handleToggleSave = async () => {
    if (!recipe) return;
    setSaving(true);
    try {
      const res = recipe.is_saved
        ? await unsaveRecipe(recipe.id)
        : await saveRecipe(recipe.id);
      setRecipe({ ...recipe, is_saved: res.is_saved });
      bumpPlannerVersion();
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isNetwork: err.isNetworkError });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddToMealPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipe) return;
    setAddingPlan(true);
    setPlanSuccess(null);
    try {
      await addToMealPlan({
        dayOfWeek: selectedDay,
        mealSlot: selectedSlot,
        recipeId: recipe.id,
      });
      setRecipe({ ...recipe, is_saved: true });
      bumpPlannerVersion();
      setPlanSuccess(`Added "${recipe.title}" to ${selectedDay} (${selectedSlot}).`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isNetwork: err.isNetworkError });
      }
    } finally {
      setAddingPlan(false);
    }
  };

  if (loading) {
    return <LoadingState message="Loading recipe instructions..." />;
  }

  if (error && !recipe) {
    return (
      <div className="space-y-4">
        <Link
          href="/recipes"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2D6A4F] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to recipes
        </Link>
        <ErrorBanner
          title={error.isNetwork ? "Cannot reach backend API" : "Recipe unavailable"}
          message={error.message}
          isNetworkError={error.isNetwork}
        />
      </div>
    );
  }

  if (!recipe) return null;

  return (
    <div className="space-y-6">
      <Link
        href="/recipes"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2D6A4F] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to recipe results
      </Link>

      {error && (
        <ErrorBanner
          title="Action failed"
          message={error.message}
          isNetworkError={error.isNetwork}
        />
      )}

      {/* Recipe header card */}
      <section className="grid gap-6 overflow-hidden rounded-3xl border border-[#EAE6DC] bg-[#F8F5EE] p-5 shadow-xs sm:p-7 lg:grid-cols-12">
        <div className="overflow-hidden rounded-2xl bg-[#EFECE3] aspect-[16/10] self-center lg:col-span-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={recipe.image_url}
            alt={recipe.title}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex flex-col justify-between space-y-4 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="rounded-lg bg-[#FDE28A] px-3 py-1 text-[#4A3604]">
                {recipe.cuisine}
              </span>
              <span className="rounded-lg bg-[#EAF5DF] px-3 py-1 text-[#1B4332]">
                {recipe.meal_category}
              </span>
              {recipe.is_vegetarian ? (
                <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D3] bg-white px-3 py-1 text-[#2D6A4F]">
                  <Leaf className="h-3.5 w-3.5" />
                  Vegetarian
                </span>
              ) : (
                <span className="rounded-lg border border-[#E5E0D3] bg-white px-3 py-1 text-[#5C6460]">
                  Egg / Non-Veg
                </span>
              )}
            </div>

            <h1 className="mt-3 text-2xl font-extrabold text-[#1E241E] sm:text-3xl">
              {recipe.title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5C6460]">{recipe.description}</p>

            <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold text-[#37423C]">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-[#2D6A4F]" />
                {recipe.cooking_time_minutes} minutes
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4 text-[#2D6A4F]" />
                {recipe.servings} servings
              </span>
            </div>
          </div>

          <div className="space-y-3 border-t border-[#E5E0D3] pt-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={handleToggleSave}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
                  recipe.is_saved
                    ? "border-[#2D6A4F] bg-[#EAF5DF] text-[#1B4332]"
                    : "border-[#DED8C8] bg-white text-[#1E241E] hover:bg-[#EFECE3]"
                }`}
              >
                <Bookmark className={`h-4 w-4 ${recipe.is_saved ? "fill-current" : ""}`} />
                {recipe.is_saved ? "Saved Recipe" : "Save Recipe"}
              </button>
            </div>

            <form onSubmit={handleAddToMealPlan} className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Day of week"
                value={selectedDay}
                onChange={(e) => setSelectedDay(e.target.value as DayOfWeek)}
                className="rounded-xl border border-[#DED8C8] bg-white px-3 py-2 text-sm font-semibold text-[#1E241E]"
              >
                {DAYS.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>

              <select
                aria-label="Meal slot"
                value={selectedSlot}
                onChange={(e) => setSelectedSlot(e.target.value as MealSlot)}
                className="rounded-xl border border-[#DED8C8] bg-white px-3 py-2 text-sm font-semibold text-[#1E241E]"
              >
                {SLOTS.map((slot) => (
                  <option key={slot.value} value={slot.value}>
                    {slot.label}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                disabled={addingPlan}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C2EB74] px-4 py-2 text-sm font-bold text-[#1E241E] shadow-xs hover:bg-[#B2DF5C] disabled:opacity-60"
              >
                <CalendarPlus className="h-4 w-4" />
                {addingPlan ? "Adding..." : "Add to weekly plan"}
              </button>
            </form>

            {planSuccess && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#EAF5DF] px-3.5 py-2.5 text-xs font-semibold text-[#1B4332]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  {planSuccess}
                </span>
                <Link href="/planner" className="font-bold underline">
                  Open Weekly Planner
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Ingredients + Instructions */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-3xl border border-[#EAE6DC] bg-white p-6 shadow-xs lg:col-span-5">
          <h2 className="text-lg font-extrabold text-[#1E241E]">
            Ingredients ({recipe.ingredients.length})
          </h2>
          <p className="mt-1 text-xs text-[#5C6460]">
            Quantities are scaled for {recipe.servings} servings.
          </p>

          <ul className="mt-4 divide-y divide-[#EFECE3]">
            {recipe.ingredients.map((ing) => {
              const norm = ing.normalized_name.toLowerCase();
              const inFridge =
                availableNormalized.has(norm) ||
                availableNormalized.has(ing.name.toLowerCase());
              const isExpiring = expiringNormalized.has(norm);

              return (
                <li key={ing.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[#1E241E]">{ing.name}</span>
                    {!ing.is_required && (
                      <span className="rounded bg-[#F8F5EE] px-1.5 py-0.5 text-[11px] font-medium text-[#5C6460]">
                        Optional
                      </span>
                    )}
                    {inFridge && (
                      <span className="rounded bg-[#EAF5DF] px-1.5 py-0.5 text-[11px] font-bold text-[#1B4332]">
                        In fridge
                      </span>
                    )}
                    {isExpiring && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-[#FFF3DB] px-1.5 py-0.5 text-[11px] font-bold text-[#8A4B08]">
                        <AlertTriangle className="h-3 w-3" />
                        Expiring soon
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-bold text-[#2D6A4F]">{ing.quantity}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-3xl border border-[#EAE6DC] bg-white p-6 shadow-xs lg:col-span-7">
          <h2 className="text-lg font-extrabold text-[#1E241E]">Step-by-Step Instructions</h2>
          <ol className="mt-4 space-y-4">
            {recipe.instructions.map((step, idx) => (
              <li key={idx} className="flex gap-3.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#C2EB74] text-xs font-extrabold text-[#1E241E]">
                  {idx + 1}
                </span>
                <p className="pt-0.5 text-sm leading-relaxed text-[#37423C]">{step}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

export default function RecipeDetailPage() {
  return (
    <Suspense fallback={<LoadingState message="Loading recipe instructions..." />}>
      <RecipeDetailContent />
    </Suspense>
  );
}
