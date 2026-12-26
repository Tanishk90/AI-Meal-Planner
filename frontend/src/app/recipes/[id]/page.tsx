"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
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
  const { confirmedIngredients, ingredients } = useFridge();

  const availableNormalized = useMemo(() => {
    const list =
      confirmedIngredients.length > 0
        ? confirmedIngredients
        : ingredients.map((i) => i.name);
    return new Set(list.map((s) => s.toLowerCase().trim()));
  }, [confirmedIngredients, ingredients]);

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
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2D6A4F] hover:underline"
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
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2D6A4F] hover:underline"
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
      <section className="grid gap-6 overflow-hidden rounded-3xl border border-[#E5DCCD] bg-white p-5 shadow-sm sm:p-7 lg:grid-cols-12">
        <div className="overflow-hidden rounded-2xl bg-[#F3ECE1] lg:col-span-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={recipe.image_url}
            alt={recipe.title}
            className="h-full max-h-80 w-full object-cover"
          />
        </div>

        <div className="flex flex-col justify-between space-y-4 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#5C6460]">
              <span className="rounded-full bg-[#F3ECE1] px-3 py-1">{recipe.cuisine}</span>
              <span className="rounded-full bg-[#F3ECE1] px-3 py-1">{recipe.meal_category}</span>
              {recipe.is_vegetarian ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F3EC] px-3 py-1 text-[#1B4332]">
                  <Leaf className="h-3.5 w-3.5" />
                  Vegetarian
                </span>
              ) : (
                <span className="rounded-full bg-stone-100 px-3 py-1 text-stone-700">
                  Non-Veg / Egg
                </span>
              )}
            </div>

            <h1 className="mt-3 text-2xl font-extrabold text-[#1F2924] sm:text-3xl">
              {recipe.title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5C6460]">{recipe.description}</p>

            <div className="mt-4 flex flex-wrap gap-4 text-sm font-medium text-[#37423C]">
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

          <div className="space-y-3 border-t border-[#F0E8DC] pt-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={handleToggleSave}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                  recipe.is_saved
                    ? "border-[#2D6A4F] bg-[#E8F3EC] text-[#1B4332]"
                    : "border-[#D6CBB8] bg-white text-[#1F2924] hover:bg-[#F3ECE1]"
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
                className="rounded-xl border border-[#D6CBB8] bg-[#FAF6F0] px-3 py-2 text-sm font-medium text-[#1F2924]"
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
                className="rounded-xl border border-[#D6CBB8] bg-[#FAF6F0] px-3 py-2 text-sm font-medium text-[#1F2924]"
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D6A4F] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#1B4332] disabled:opacity-60"
              >
                <CalendarPlus className="h-4 w-4" />
                {addingPlan ? "Adding..." : "Add to weekly plan"}
              </button>
            </form>

            {planSuccess && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#E8F3EC] px-3.5 py-2.5 text-xs font-medium text-[#1B4332]">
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
        <section className="rounded-2xl border border-[#E5DCCD] bg-white p-6 shadow-sm lg:col-span-5">
          <h2 className="text-lg font-bold text-[#1F2924]">
            Ingredients ({recipe.ingredients.length})
          </h2>
          <p className="mt-1 text-xs text-[#5C6460]">
            Quantities are scaled for {recipe.servings} servings.
          </p>

          <ul className="mt-4 divide-y divide-[#F0E8DC]">
            {recipe.ingredients.map((ing) => {
              const inFridge =
                availableNormalized.has(ing.normalized_name.toLowerCase()) ||
                availableNormalized.has(ing.name.toLowerCase());
              return (
                <li key={ing.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div>
                    <span className="font-medium text-[#1F2924]">{ing.name}</span>
                    {!ing.is_required && (
                      <span className="ml-2 rounded bg-[#F3ECE1] px-1.5 py-0.5 text-[11px] font-medium text-[#5C6460]">
                        Optional
                      </span>
                    )}
                    {inFridge && (
                      <span className="ml-2 rounded bg-[#E8F3EC] px-1.5 py-0.5 text-[11px] font-semibold text-[#1B4332]">
                        In fridge
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-semibold text-[#2D6A4F]">{ing.quantity}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-2xl border border-[#E5DCCD] bg-white p-6 shadow-sm lg:col-span-7">
          <h2 className="text-lg font-bold text-[#1F2924]">Step-by-Step Instructions</h2>
          <ol className="mt-4 space-y-4">
            {recipe.instructions.map((step, idx) => (
              <li key={idx} className="flex gap-3.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2D6A4F] text-xs font-bold text-white">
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
