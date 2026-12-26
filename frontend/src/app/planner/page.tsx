"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  CalendarDays,
  Check,
  Copy,
  Database,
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
  listRecipes,
  listSavedRecipes,
  unsaveRecipe,
} from "@/lib/api";
import type {
  DayOfWeek,
  MealPlanEntry,
  MealSlot,
  RecipeSummary,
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

const CHECKED_STORAGE_KEY = "fridge_to_feast_checked_shopping_v1";

export default function PlannerPage() {
  const { confirmedIngredients, ingredients, inventoryItems, bumpPlannerVersion } = useFridge();
  const fridgeItems = useMemo(
    () =>
      confirmedIngredients.length > 0
        ? confirmedIngredients
        : ingredients.map((i) => i.name.trim()).filter(Boolean),
    [confirmedIngredients, ingredients]
  );

  const [savedRecipes, setSavedRecipes] = useState<SavedRecipeEntry[]>([]);
  const [allRecipes, setAllRecipes] = useState<RecipeSummary[]>([]);
  const [mealPlan, setMealPlan] = useState<MealPlanEntry[]>([]);
  const [shoppingList, setShoppingList] = useState<ShoppingListResponse | null>(null);
  const [subtractFridge, setSubtractFridge] = useState(true);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const [selectedDayFilter, setSelectedDayFilter] = useState<DayOfWeek | "All">("All");
  const [assignRecipeId, setAssignRecipeId] = useState<number | "">("");
  const [assignDay, setAssignDay] = useState<DayOfWeek>("Monday");
  const [assignSlot, setAssignSlot] = useState<MealSlot>("dinner");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; isNetwork: boolean } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Restore checked grocery boxes across reloads
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = localStorage.getItem(CHECKED_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, boolean>;
          if (parsed && typeof parsed === "object") {
            setCheckedItems(parsed);
          }
        }
      } catch {
        // Ignore storage read issues
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const updateCheckedItem = (normName: string, checked: boolean) => {
    setCheckedItems((prev) => {
      const next = { ...prev, [normName]: checked };
      try {
        localStorage.setItem(CHECKED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues
      }
      return next;
    });
  };

  const clearCheckedItems = () => {
    setCheckedItems({});
    try {
      localStorage.removeItem(CHECKED_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const fetchPlannerData = useCallback(async () => {
    const [saved, catalog, plan, shop] = await Promise.all([
      listSavedRecipes(),
      listRecipes(),
      getMealPlan(),
      getShoppingList(subtractFridge ? fridgeItems : [], subtractFridge),
    ]);
    return { saved, catalog, plan, shop };
  }, [subtractFridge, fridgeItems]);

  useEffect(() => {
    let cancelled = false;
    fetchPlannerData()
      .then(({ saved, catalog, plan, shop }) => {
        if (cancelled) return;
        setSavedRecipes(saved);
        setAllRecipes(catalog);
        setMealPlan(plan);
        setShoppingList(shop);
        setAssignRecipeId((prev) => {
          if (prev !== "") return prev;
          if (saved.length > 0) return saved[0].recipe_id;
          if (catalog.length > 0) return catalog[0].id;
          return "";
        });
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
    const shop = await getShoppingList(
      nextSubtract ? fridgeItems : [],
      nextSubtract
    );
    setShoppingList(shop);
  };

  const handleAssignRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignRecipeId) return;
    try {
      await addToMealPlan({
        dayOfWeek: assignDay,
        mealSlot: assignSlot,
        recipeId: Number(assignRecipeId),
      });
      bumpPlannerVersion();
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
      bumpPlannerVersion();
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
      bumpPlannerVersion();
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

  const savedIdSet = useMemo(() => new Set(savedRecipes.map((s) => s.recipe_id)), [savedRecipes]);
  const otherRecipes = useMemo(
    () => allRecipes.filter((r) => !savedIdSet.has(r.id)),
    [allRecipes, savedIdSet]
  );

  const visibleDays = useMemo(
    () => (selectedDayFilter === "All" ? DAYS : DAYS.filter((d) => d === selectedDayFilter)),
    [selectedDayFilter]
  );

  const totalFridgeCount = Math.max(
    fridgeItems.length,
    inventoryItems.length,
    shoppingList?.fridge_items_used ?? 0
  );

  const checkedCount = useMemo(
    () =>
      shoppingList
        ? shoppingList.items.filter((i) => Boolean(checkedItems[i.normalized_name])).length
        : 0,
    [shoppingList, checkedItems]
  );

  if (loading) {
    return <LoadingState message="Loading your weekly meal planner..." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E241E] sm:text-3xl">
            Weekly Meal Planner &amp; Shopping List
          </h1>
          <p className="mt-1 text-sm text-[#5C6460]">
            Assign saved or catalog recipes to breakfast, lunch, or dinner and generate a missing
            ingredients list synced with your fridge.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/review"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DED8C8] bg-white px-3.5 py-2 text-xs font-bold text-[#1E241E] hover:bg-[#EFECE3]"
          >
            <Database className="h-3.5 w-3.5 text-[#2D6A4F]" />
            Fridge ({totalFridgeCount})
          </Link>
          <Link
            href="/recipes"
            className="inline-flex items-center gap-2 rounded-xl bg-[#C2EB74] px-4 py-2 text-xs font-bold text-[#1E241E] shadow-xs hover:bg-[#B2DF5C]"
          >
            Browse recipes
          </Link>
        </div>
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
      <section
        id="saved-meals"
        className="scroll-mt-20 rounded-3xl border border-[#EAE6DC] bg-[#F8F5EE] p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bookmark className="h-5 w-5 text-[#2D6A4F]" />
            <h2 className="text-lg font-extrabold text-[#1E241E]">
              Saved Meals &amp; Quick Assign ({savedRecipes.length})
            </h2>
          </div>

          {(savedRecipes.length > 0 || allRecipes.length > 0) && (
            <form onSubmit={handleAssignRecipe} className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Choose recipe to assign"
                value={assignRecipeId}
                onChange={(e) => setAssignRecipeId(Number(e.target.value))}
                className="max-w-[230px] rounded-xl border border-[#DED8C8] bg-white px-3 py-2 text-xs font-bold text-[#1E241E]"
              >
                {savedRecipes.length > 0 && (
                  <optgroup label="Saved Meals">
                    {savedRecipes.map((saved) => (
                      <option key={`saved-${saved.recipe_id}`} value={saved.recipe_id}>
                        {saved.recipe.title}
                      </option>
                    ))}
                  </optgroup>
                )}
                {otherRecipes.length > 0 && (
                  <optgroup label="All Seeded Recipes">
                    {otherRecipes.map((r) => (
                      <option key={`all-${r.id}`} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>

              <select
                aria-label="Choose day"
                value={assignDay}
                onChange={(e) => setAssignDay(e.target.value as DayOfWeek)}
                className="rounded-xl border border-[#DED8C8] bg-white px-3 py-2 text-xs font-bold text-[#1E241E]"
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
                className="rounded-xl border border-[#DED8C8] bg-white px-3 py-2 text-xs font-bold text-[#1E241E]"
              >
                {SLOTS.map((slot) => (
                  <option key={slot.key} value={slot.key}>
                    {slot.label}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C2EB74] px-4 py-2 text-xs font-bold text-[#1E241E] shadow-xs hover:bg-[#B2DF5C]"
              >
                <Plus className="h-4 w-4" />
                Assign to plan
              </button>
            </form>
          )}
        </div>

        {savedRecipes.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-[#D6D0C1] bg-white p-6 text-center text-sm text-[#5C6460]">
            No saved recipes yet. Pick any recipe from the selector above or open a recipe in{" "}
            <Link href="/recipes" className="font-bold text-[#2D6A4F] underline">
              Recipes Menu
            </Link>{" "}
            and click <strong>Save Recipe</strong>.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {savedRecipes.map((saved) => (
              <div
                key={saved.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#EAE6DC] bg-white p-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={saved.recipe.image_url}
                    alt={saved.recipe.title}
                    className="h-10 w-10 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0">
                    <Link
                      href={`/recipes/${saved.recipe_id}`}
                      className="block truncate text-sm font-bold text-[#1E241E] hover:text-[#2D6A4F]"
                    >
                      {saved.recipe.title}
                    </Link>
                    <p className="text-xs text-[#5C6460]">
                      {saved.recipe.cuisine} • {saved.recipe.cooking_time_minutes} min
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleUnsave(saved.recipe_id)}
                  aria-label={`Unsave ${saved.recipe.title}`}
                  className="rounded-xl p-1.5 text-[#6A5D52] hover:bg-red-100 hover:text-red-700"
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-[#2D6A4F]" />
              <h2 className="text-lg font-extrabold text-[#1E241E]">
                7-Day Schedule ({mealPlan.length} meals)
              </h2>
            </div>

            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setSelectedDayFilter("All")}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  selectedDayFilter === "All"
                    ? "bg-[#C2EB74] text-[#1E241E]"
                    : "bg-[#F8F5EE] text-[#5C6460] hover:bg-[#EFECE3]"
                }`}
              >
                All
              </button>
              {DAYS.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDayFilter(day)}
                  className={`rounded-lg px-2 py-1 text-xs font-bold transition ${
                    selectedDayFilter === day
                      ? "bg-[#C2EB74] text-[#1E241E]"
                      : "bg-[#F8F5EE] text-[#5C6460] hover:bg-[#EFECE3]"
                  }`}
                >
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {visibleDays.map((day) => {
              const dayEntries = mealPlan.filter((e) => e.day_of_week === day);
              return (
                <div
                  key={day}
                  className="rounded-2xl border border-[#EAE6DC] bg-white p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-[#1E241E]">{day}</h3>
                    {dayEntries.length > 0 && (
                      <span className="rounded-full bg-[#EAF5DF] px-2.5 py-0.5 text-[11px] font-bold text-[#1B4332]">
                        {dayEntries.length} planned
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                    {SLOTS.map((slot) => {
                      const slotEntries = dayEntries.filter((e) => e.meal_slot === slot.key);
                      return (
                        <div
                          key={slot.key}
                          className="rounded-xl border border-[#EFECE3] bg-[#F8F5EE]/90 p-2.5"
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
                                  className="flex items-start justify-between gap-1.5 rounded-lg border border-[#EAE6DC] bg-white p-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <Link
                                      href={`/recipes/${entry.recipe_id}`}
                                      className="block truncate font-bold text-[#1E241E] hover:text-[#2D6A4F]"
                                    >
                                      {entry.recipe.title}
                                    </Link>
                                    <span className="text-[10px] text-[#636B65]">
                                      {entry.recipe.cooking_time_minutes} min
                                    </span>
                                  </div>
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
        <section id="shopping-list" className="scroll-mt-20 lg:col-span-5">
          <div className="sticky top-6 rounded-3xl border border-[#EAE6DC] bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5 text-[#2D6A4F]" />
                <h2 className="text-lg font-extrabold text-[#1E241E]">Combined Shopping List</h2>
              </div>

              <div className="flex items-center gap-1.5">
                {checkedCount > 0 && (
                  <button
                    type="button"
                    onClick={clearCheckedItems}
                    className="rounded-lg border border-[#DED8C8] px-2.5 py-1 text-xs font-semibold text-[#5C6460] hover:bg-[#F8F5EE]"
                  >
                    Clear ({checkedCount})
                  </button>
                )}

                {shoppingList && shoppingList.items.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyShoppingList}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DED8C8] px-2.5 py-1 text-xs font-bold text-[#1E241E] hover:bg-[#F8F5EE]"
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
            </div>

            {totalFridgeCount > 0 && (
              <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-xl bg-[#F8F5EE] px-3 py-2 text-xs font-medium text-[#37423C]">
                <input
                  type="checkbox"
                  checked={subtractFridge}
                  onChange={(e) => setSubtractFridge(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#2D6A4F]"
                />
                Hide {totalFridgeCount} ingredients already in my fridge
              </label>
            )}

            {!shoppingList || shoppingList.total_planned_meals === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[#D6D0C1] bg-[#F8F5EE] p-6 text-center text-sm text-[#5C6460]">
                Add meals to your weekly schedule to generate your combined shopping list.
              </div>
            ) : shoppingList.items.length === 0 ? (
              <div className="mt-4 rounded-2xl bg-[#EAF5DF] p-5 text-center text-sm font-semibold text-[#1B4332]">
                You already have every ingredient needed for your {shoppingList.total_planned_meals}{" "}
                planned meals!
              </div>
            ) : (
              <div className="mt-4">
                <p className="text-xs font-semibold text-[#5C6460]">
                  {shoppingList.total_items} missing ingredients across{" "}
                  {shoppingList.total_planned_meals} planned meals
                </p>
                <ul className="mt-3 max-h-[520px] divide-y divide-[#EFECE3] overflow-y-auto pr-1">
                  {shoppingList.items.map((item) => {
                    const checked = Boolean(checkedItems[item.normalized_name]);
                    return (
                      <li key={item.normalized_name} className="py-2.5">
                        <label className="flex cursor-pointer items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              updateCheckedItem(item.normalized_name, e.target.checked)
                            }
                            className="mt-1 h-4 w-4 rounded accent-[#2D6A4F]"
                          />
                          <div className={`flex-1 text-sm ${checked ? "line-through opacity-55" : ""}`}>
                            <p className="font-bold text-[#1E241E]">{item.display_name}</p>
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
