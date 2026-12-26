"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  CalendarDays,
  Check,
  Copy,
  Plus,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { useFridge } from "@/components/FridgeContext";
import { ErrorBanner, LoadingState } from "@/components/StatusBanner";
import {
  addToMealPlan,
  ApiError,
  deleteMealPlanEntry,
  getMealPlan,
  getShoppingList,
  listSavedRecipes,
  unsaveRecipe,
} from "@/lib/api";
import type {
  DayOfWeek,
  MealPlanEntry,
  MealSlot,
  SavedRecipeEntry,
  ShoppingListResponse,
} from "@/lib/types";

const DAYS: DayOfWeek[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const SLOTS: { key: MealSlot; label: string }[] = [
  { key: "breakfast", label: "Breakfast" },
  { key: "lunch", label: "Lunch" },
  { key: "dinner", label: "Dinner" },
];

export default function PlannerPage() {
  const { confirmedIngredients, ingredients } = useFridge();
  const fridgeItems = useMemo(
    () =>
      confirmedIngredients.length > 0
        ? confirmedIngredients
        : ingredients.map((i) => i.name.trim()).filter(Boolean),
    [confirmedIngredients, ingredients]
  );

  const [savedRecipes, setSavedRecipes] = useState<SavedRecipeEntry[]>([]);
  const [mealPlan, setMealPlan] = useState<MealPlanEntry[]>([]);
  const [shoppingList, setShoppingList] = useState<ShoppingListResponse | null>(null);
  const [subtractFridge, setSubtractFridge] = useState(true);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const [assignRecipeId, setAssignRecipeId] = useState<number | "">("");
  const [assignDay, setAssignDay] = useState<DayOfWeek>("Monday");
  const [assignSlot, setAssignSlot] = useState<MealSlot>("dinner");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; isNetwork: boolean } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const fetchPlannerData = useCallback(async () => {
    const [saved, plan, shop] = await Promise.all([
      listSavedRecipes(),
      getMealPlan(),
      getShoppingList(subtractFridge ? fridgeItems : []),
    ]);
    return { saved, plan, shop };
  }, [subtractFridge, fridgeItems]);

  useEffect(() => {
    let cancelled = false;
    fetchPlannerData()
      .then(({ saved, plan, shop }) => {
        if (cancelled) return;
        setSavedRecipes(saved);
        setMealPlan(plan);
        setShoppingList(shop);
        setAssignRecipeId((prev) => (prev === "" && saved.length > 0 ? saved[0].recipe_id : prev));
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError) {
          setError({ message: err.message, isNetwork: err.isNetworkError });
        } else {
          setError({ message: "Failed to load meal planner.", isNetwork: false });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchPlannerData, reloadTick]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  };

  const refreshShoppingList = async (nextSubtract = subtractFridge) => {
    const shop = await getShoppingList(nextSubtract ? fridgeItems : []);
    setShoppingList(shop);
  };

  const handleAssignSaved = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignRecipeId) return;
    try {
      await addToMealPlan({
        dayOfWeek: assignDay,
        mealSlot: assignSlot,
        recipeId: Number(assignRecipeId),
      });
      setReloadTick((t) => t + 1);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isNetwork: err.isNetworkError });
      }
    }
  };

  const handleDeleteEntry = async (entryId: number) => {
    try {
      await deleteMealPlanEntry(entryId);
      setMealPlan((prev) => prev.filter((e) => e.id !== entryId));
      await refreshShoppingList();
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isNetwork: err.isNetworkError });
      }
    }
  };

  const handleUnsave = async (recipeId: number) => {
    try {
      await unsaveRecipe(recipeId);
      setSavedRecipes((prev) => prev.filter((s) => s.recipe_id !== recipeId));
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isNetwork: err.isNetworkError });
      }
    }
  };

  const handleCopyShoppingList = async () => {
    if (!shoppingList) return;
    const text = shoppingList.items
      .map((item) => `- ${item.display_name}: ${item.quantities.join("; ")}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be restricted in non-HTTPS contexts
    }
  };

  if (loading) {
    return <LoadingState message="Loading your weekly meal planner..." />;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1F2924] sm:text-3xl">
            Weekly Meal Planner &amp; Shopping List
          </h1>
          <p className="mt-1 text-sm text-[#5C6460]">
            Assign saved recipes to breakfast, lunch, or dinner and automatically build a missing
            ingredients list.
          </p>
        </div>

        <Link
          href="/recipes"
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D6A4F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1B4332]"
        >
          Browse recipes
        </Link>
      </div>

      {error && (
        <ErrorBanner
          title={error.isNetwork ? "Cannot reach backend API" : "Planner error"}
          message={error.message}
          isNetworkError={error.isNetwork}
          onRetry={handleRetry}
        />
      )}

      {/* Saved recipes & quick assign */}
      <section className="rounded-2xl border border-[#E5DCCD] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bookmark className="h-5 w-5 text-[#2D6A4F]" />
            <h2 className="text-lg font-bold text-[#1F2924]">
              Saved Recipes ({savedRecipes.length})
            </h2>
          </div>

          {savedRecipes.length > 0 && (
            <form onSubmit={handleAssignSaved} className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Choose saved recipe"
                value={assignRecipeId}
                onChange={(e) => setAssignRecipeId(Number(e.target.value))}
                className="rounded-xl border border-[#D6CBB8] bg-[#FAF6F0] px-3 py-2 text-sm font-medium text-[#1F2924]"
              >
                {savedRecipes.map((saved) => (
                  <option key={saved.recipe_id} value={saved.recipe_id}>
                    {saved.recipe.title}
                  </option>
                ))}
              </select>

              <select
                aria-label="Choose day"
                value={assignDay}
                onChange={(e) => setAssignDay(e.target.value as DayOfWeek)}
                className="rounded-xl border border-[#D6CBB8] bg-[#FAF6F0] px-3 py-2 text-sm font-medium text-[#1F2924]"
              >
                {DAYS.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>

              <select
                aria-label="Choose meal slot"
                value={assignSlot}
                onChange={(e) => setAssignSlot(e.target.value as MealSlot)}
                className="rounded-xl border border-[#D6CBB8] bg-[#FAF6F0] px-3 py-2 text-sm font-medium text-[#1F2924]"
              >
                {SLOTS.map((slot) => (
                  <option key={slot.key} value={slot.key}>
                    {slot.label}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D6A4F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1B4332]"
              >
                <Plus className="h-4 w-4" />
                Assign to plan
              </button>
            </form>
          )}
        </div>

        {savedRecipes.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#D6CBB8] bg-[#FAF6F0] p-6 text-center text-sm text-[#5C6460]">
            No saved recipes yet. Open any recipe from{" "}
            <Link href="/recipes" className="font-semibold text-[#2D6A4F] underline">
              Recipes
            </Link>{" "}
            and click <strong>Save Recipe</strong> or <strong>Add to weekly plan</strong>.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {savedRecipes.map((saved) => (
              <div
                key={saved.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E5DCCD] bg-[#FAF6F0] p-3"
              >
                <div className="min-w-0">
                  <Link
                    href={`/recipes/${saved.recipe_id}`}
                    className="block truncate text-sm font-bold text-[#1F2924] hover:text-[#2D6A4F]"
                  >
                    {saved.recipe.title}
                  </Link>
                  <p className="text-xs text-[#5C6460]">
                    {saved.recipe.cuisine} • {saved.recipe.cooking_time_minutes} min
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleUnsave(saved.recipe_id)}
                  aria-label={`Unsave ${saved.recipe.title}`}
                  className="rounded-lg p-1.5 text-[#6A5D52] hover:bg-red-100 hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Main planner + shopping list grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* 7-day weekly grid */}
        <section className="space-y-4 lg:col-span-7">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-[#2D6A4F]" />
            <h2 className="text-lg font-bold text-[#1F2924]">7-Day Schedule</h2>
          </div>

          <div className="space-y-3">
            {DAYS.map((day) => {
              const dayEntries = mealPlan.filter((e) => e.day_of_week === day);
              return (
                <div
                  key={day}
                  className="rounded-2xl border border-[#E5DCCD] bg-white p-4 shadow-sm"
                >
                  <h3 className="text-sm font-bold text-[#1F2924]">{day}</h3>
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                    {SLOTS.map((slot) => {
                      const slotEntries = dayEntries.filter((e) => e.meal_slot === slot.key);
                      return (
                        <div
                          key={slot.key}
                          className="rounded-xl border border-[#F0E8DC] bg-[#FAF6F0]/80 p-2.5"
                        >
                          <p className="text-[11px] font-bold uppercase tracking-wide text-[#5C6460]">
                            {slot.label}
                          </p>
                          {slotEntries.length === 0 ? (
                            <p className="mt-1.5 text-xs italic text-[#9A9287]">Empty</p>
                          ) : (
                            <ul className="mt-1.5 space-y-1.5">
                              {slotEntries.map((entry) => (
                                <li
                                  key={entry.id}
                                  className="flex items-start justify-between gap-1.5 rounded-lg bg-white p-2 text-xs shadow-xs"
                                >
                                  <Link
                                    href={`/recipes/${entry.recipe_id}`}
                                    className="font-semibold text-[#1F2924] hover:text-[#2D6A4F]"
                                  >
                                    {entry.recipe.title}
                                  </Link>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteEntry(entry.id)}
                                    aria-label={`Remove ${entry.recipe.title} from ${day} ${slot.label}`}
                                    className="shrink-0 text-[#6A5D52] hover:text-red-700"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Combined shopping list */}
        <section className="lg:col-span-5">
          <div className="sticky top-24 rounded-2xl border border-[#E5DCCD] bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5 text-[#2D6A4F]" />
                <h2 className="text-lg font-bold text-[#1F2924]">Combined Shopping List</h2>
              </div>

              {shoppingList && shoppingList.items.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopyShoppingList}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D6CBB8] px-2.5 py-1 text-xs font-semibold text-[#37423C] hover:bg-[#F3ECE1]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#2D6A4F]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              )}
            </div>

            {fridgeItems.length > 0 && (
              <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-[#5C6460]">
                <input
                  type="checkbox"
                  checked={subtractFridge}
                  onChange={(e) => setSubtractFridge(e.target.checked)}
                  className="h-4 w-4 rounded border-[#D6CBB8] accent-[#2D6A4F]"
                />
                Hide {fridgeItems.length} ingredients already in my fridge
              </label>
            )}

            {!shoppingList || shoppingList.total_planned_meals === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-[#D6CBB8] bg-[#FAF6F0] p-6 text-center text-sm text-[#5C6460]">
                Add meals to your weekly schedule to generate your combined shopping list.
              </div>
            ) : shoppingList.items.length === 0 ? (
              <div className="mt-4 rounded-xl bg-[#E8F3EC] p-5 text-center text-sm font-medium text-[#1B4332]">
                You already have every ingredient needed for your {shoppingList.total_planned_meals}{" "}
                planned meals!
              </div>
            ) : (
              <div className="mt-4">
                <p className="text-xs text-[#5C6460]">
                  {shoppingList.total_items} missing ingredients across{" "}
                  {shoppingList.total_planned_meals} planned meals
                </p>
                <ul className="mt-3 max-h-[520px] divide-y divide-[#F0E8DC] overflow-y-auto pr-1">
                  {shoppingList.items.map((item) => {
                    const checked = Boolean(checkedItems[item.normalized_name]);
                    return (
                      <li key={item.normalized_name} className="py-2.5">
                        <label className="flex cursor-pointer items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setCheckedItems((prev) => ({
                                ...prev,
                                [item.normalized_name]: e.target.checked,
                              }))
                            }
                            className="mt-1 h-4 w-4 rounded border-[#D6CBB8] accent-[#2D6A4F]"
                          />
                          <div className={`flex-1 text-sm ${checked ? "line-through opacity-55" : ""}`}>
                            <p className="font-semibold text-[#1F2924]">{item.display_name}</p>
                            <p className="text-xs text-[#5C6460]">
                              {item.quantities.join(" • ")}
                            </p>
                          </div>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
