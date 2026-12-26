"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  Bookmark,
  CalendarDays,
  Camera,
  Check,
  ChefHat,
  Clock,
  LayoutGrid,
  Leaf,
  ListChecks,
  Menu,
  Plus,
  Search,
  ShoppingCart,
  Sparkles,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useFridge } from "@/components/FridgeContext";
import {
  addToMealPlan,
  getHealth,
  getMealPlan,
  listRecipes,
  listSavedRecipes,
  matchRecipes,
} from "@/lib/api";
import type { HealthResponse, MatchedRecipe, RecipeSummary } from "@/lib/types";

const NAV_LINKS = [
  { href: "/", label: "Dashboard", icon: LayoutGrid },
  { href: "/review", label: "Ingredients", icon: ListChecks },
  { href: "/recipes", label: "Recipes Menu", icon: UtensilsCrossed },
  { href: "/planner", label: "Meal Plan", icon: CalendarDays },
];

const PAGE_TITLES: { prefix: string; title: string }[] = [
  { prefix: "/review", title: "Ingredient Review" },
  { prefix: "/recipes/", title: "Recipe Details" },
  { prefix: "/recipes", title: "Healthy Menu & Matches" },
  { prefix: "/planner", title: "Weekly Meal Plan" },
  { prefix: "/", title: "Fridge Dashboard" },
];

function isMatchedRecipe(r: MatchedRecipe | RecipeSummary): r is MatchedRecipe {
  return "match_score" in r;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    ingredients,
    confirmedIngredients,
    expiringSoonCount,
    searchQuery,
    setSearchQuery,
    plannerVersion,
    bumpPlannerVersion,
  } = useFridge();

  const activeIngredientNames = useMemo(
    () =>
      confirmedIngredients.length > 0
        ? confirmedIngredients
        : ingredients.map((i) => i.name.trim()).filter(Boolean),
    [confirmedIngredients, ingredients]
  );

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [popularRecipes, setPopularRecipes] = useState<RecipeSummary[]>([]);
  const [personalizedMatches, setPersonalizedMatches] = useState<MatchedRecipe[]>([]);
  const [quickPicks, setQuickPicks] = useState<RecipeSummary[]>([]);
  const [savedCount, setSavedCount] = useState(0);
  const [plannedCount, setPlannedCount] = useState(0);
  const [addedId, setAddedId] = useState<number | null>(null);

  const activeTitle =
    PAGE_TITLES.find((item) =>
      item.prefix === "/" ? pathname === "/" : pathname.startsWith(item.prefix)
    )?.title ?? "Fridge to Feast";

  const uncertainCount = ingredients.filter((i) => i.uncertain).length;
  const activeFridgeCount = activeIngredientNames.length;

  useEffect(() => {
    let cancelled = false;
    getHealth()
      .then((res) => {
        if (!cancelled) setHealth(res);
      })
      .catch(() => {
        // Handled per-page with detailed ErrorBanner
      });

    listRecipes()
      .then((all) => {
        if (cancelled) return;
        const indianVeg = all.filter((r) => r.cuisine === "Indian" && r.is_vegetarian).slice(0, 3);
        const breakfasts = all
          .filter((r) => r.meal_category === "Breakfast" && r.cooking_time_minutes <= 20)
          .slice(0, 3);
        setPopularRecipes(indianVeg.length ? indianVeg : all.slice(0, 3));
        setQuickPicks(breakfasts.length ? breakfasts : all.slice(3, 6));
      })
      .catch(() => {
        // Handled on pages
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (activeIngredientNames.length === 0) {
      Promise.resolve().then(() => {
        if (!cancelled) setPersonalizedMatches([]);
      });
      return () => {
        cancelled = true;
      };
    }

    matchRecipes({
      ingredients: activeIngredientNames,
      vegetarianOnly: false,
      maxCookingTime: null,
      prioritizeExpiring: expiringSoonCount > 0,
    })
      .then((res) => {
        if (!cancelled) {
          setPersonalizedMatches(res.recipes.slice(0, 3));
        }
      })
      .catch(() => {
        // Ignore quietly in rail
      });

    return () => {
      cancelled = true;
    };
  }, [activeIngredientNames, expiringSoonCount, plannerVersion]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listSavedRecipes(), getMealPlan()])
      .then(([saved, plan]) => {
        if (cancelled) return;
        setSavedCount(saved.length);
        setPlannedCount(plan.length);
      })
      .catch(() => {
        // Ignore if backend unreachable
      });
    return () => {
      cancelled = true;
    };
  }, [plannerVersion, pathname]);

  const handleQuickAddToPlan = async (recipe: RecipeSummary) => {
    try {
      await addToMealPlan({
        dayOfWeek: "Monday",
        mealSlot: recipe.meal_category === "Breakfast" ? "breakfast" : "dinner",
        recipeId: recipe.id,
      });
      setAddedId(recipe.id);
      bumpPlannerVersion();
      setTimeout(() => setAddedId((cur) => (cur === recipe.id ? null : cur)), 1800);
    } catch {
      // Ignore quietly in quick rail
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pathname !== "/" && pathname !== "/recipes") {
      router.push("/recipes");
    }
  };

  return (
    <div className="min-h-screen bg-[#EFECE3] p-0 sm:p-4 lg:p-6">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-[1440px] overflow-hidden bg-[#FDFCF8] shadow-sm sm:rounded-[28px] sm:border sm:border-[#E5E0D3]">
        {/* Mobile drawer overlay */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/30 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Left Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex w-60 shrink-0 flex-col justify-between border-r border-[#EAE6DC] bg-[#FDFCF8] p-5 transition-transform lg:static lg:translate-x-0 ${
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C2EB74] text-[#1B4332] shadow-xs">
                  <ChefHat className="h-5 w-5" />
                </span>
                <span className="text-lg font-extrabold tracking-tight text-[#1E241E]">
                  Fridge to Feast
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-[#5C6460] hover:bg-[#F2EFE7] lg:hidden"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="mt-7 space-y-1.5" aria-label="Primary">
              {NAV_LINKS.map(({ href, label, icon: Icon }) => {
                const active =
                  href === "/"
                    ? pathname === "/"
                    : pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                      active
                        ? "bg-[#C2EB74] text-[#1E241E] shadow-xs"
                        : "text-[#636B65] hover:bg-[#F4F1E8] hover:text-[#1E241E]"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4" />
                      <span>{label}</span>
                    </span>
                    {href === "/review" && (uncertainCount > 0 || activeFridgeCount > 0) && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          uncertainCount > 0
                            ? "bg-[#F9B572] text-[#3B2106]"
                            : "bg-[#E8F3EC] text-[#1B4332]"
                        }`}
                      >
                        {uncertainCount > 0 ? uncertainCount : activeFridgeCount}
                      </span>
                    )}
                    {href === "/planner" && plannedCount > 0 && (
                      <span className="rounded-full bg-[#1B4332] px-2 py-0.5 text-[11px] font-bold text-white">
                        {plannedCount}
                      </span>
                    )}
                  </Link>
                );
              })}

              <Link
                href="/planner#saved-meals"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#636B65] transition hover:bg-[#F4F1E8] hover:text-[#1E241E]"
              >
                <span className="flex items-center gap-3">
                  <Bookmark className="h-4 w-4" />
                  <span>Saved Meals</span>
                </span>
                {savedCount > 0 && (
                  <span className="rounded-full bg-[#F2EFE7] px-2 py-0.5 text-[11px] font-bold text-[#37423C]">
                    {savedCount}
                  </span>
                )}
              </Link>

              <Link
                href="/planner#shopping-list"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#636B65] transition hover:bg-[#F4F1E8] hover:text-[#1E241E]"
              >
                <ShoppingCart className="h-4 w-4" />
                <span>Shopping List</span>
              </Link>
            </nav>
          </div>

          {/* Warm amber bottom kitchen card (like reference promo card) */}
          <div className="mt-6 space-y-3">
            <div className="rounded-2xl bg-gradient-to-br from-[#FDE28A] to-[#F7CA63] p-4 text-[#2C2208]">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/75 text-[#2D6A4F]">
                <Sparkles className="h-4 w-4" />
              </div>
              <p className="mt-3 text-xs font-medium leading-relaxed">
                Snap your fridge shelves and let{" "}
                <span className="font-bold">Fridge to Feast</span> rank tonight&apos;s meals!
              </p>
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#C2EB74] px-3 py-2 text-xs font-bold text-[#1E241E] shadow-xs transition hover:bg-[#B2DF5C]"
              >
                <Camera className="h-3.5 w-3.5" />
                Scan Fridge
              </Link>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#EAE6DC] bg-[#F8F5EE] px-3 py-2 text-xs text-[#5C6460]">
              <span>Vision Engine</span>
              <span className="font-bold text-[#2D6A4F]">
                {health ? (health.ai_configured ? "AI Active" : "Demo Mode") : "Checking..."}
              </span>
            </div>
          </div>
        </aside>

        {/* Center Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header */}
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE6DC] px-5 py-4 sm:flex-nowrap sm:px-7">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-xl border border-[#E5E0D3] p-2 text-[#37423C] hover:bg-[#F4F1E8] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="truncate text-xl font-extrabold tracking-tight text-[#1E241E] sm:text-2xl">
                {activeTitle}
              </h1>
            </div>

            <div className="flex flex-1 items-center justify-end gap-2.5 sm:flex-initial">
              <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-56 md:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8A8379]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search recipes or ingredients..."
                  className="w-full rounded-xl border border-[#E5E0D3] bg-[#F8F5EE] py-2 pr-3 pl-9 text-sm text-[#1E241E] placeholder-[#8A8379] focus:border-[#2D6A4F] focus:bg-white focus:outline-none"
                />
              </form>

              <Link
                href="/"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#C2EB74] px-4 py-2 text-sm font-bold text-[#1E241E] shadow-xs transition hover:bg-[#B2DF5C]"
              >
                <Camera className="h-4 w-4" />
                Scan your fridge
              </Link>
            </div>
          </header>

          {/* Main page body */}
          <main className="flex-1 px-5 py-6 sm:px-7">{children}</main>

          {/* Subtle footer */}
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE6DC] px-5 py-3.5 text-xs text-[#7A7E78] sm:px-7">
            <span>Fridge to Feast • Founded by Tanishk • Confirm visible ingredients before cooking</span>
            <span>No quantities, freshness, or food safety are inferred from photos</span>
          </footer>
        </div>

        {/* Right Utility Rail (Desktop XL) */}
        <aside className="hidden w-80 shrink-0 flex-col gap-6 border-l border-[#EAE6DC] bg-[#FDFCF8] p-5 xl:flex">
          {/* Founder / Kitchen Profile Pill */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2D6A4F] text-sm font-bold text-white">
                T
              </span>
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-bold text-[#1E241E]">Tanishk</p>
                  <span className="rounded-md bg-[#EAF5DF] px-1.5 py-0.5 text-[10px] font-bold text-[#1B4332]">
                    Founder
                  </span>
                </div>
                <p className="text-xs text-[#636B65]">
                  {activeFridgeCount > 0
                    ? `${activeFridgeCount} fridge items ready`
                    : health?.ai_configured
                      ? "AI Vision ready"
                      : "Demo Mode ready"}
                </p>
                {expiringSoonCount > 0 && (
                  <Link
                    href="/review"
                    className="mt-1 inline-flex items-center gap-1 rounded-md bg-[#FFF3DB] px-1.5 py-0.5 text-[10px] font-bold text-[#8A4B08]"
                  >
                    <AlertTriangle className="h-2.5 w-2.5" />
                    {expiringSoonCount} expiring soon
                  </Link>
                )}
              </div>
            </div>
            <Link
              href="/review"
              title="Review ingredients"
              className="relative rounded-xl border border-[#E5E0D3] bg-[#F8F5EE] p-2.5 text-[#37423C] hover:bg-[#EFECE3]"
            >
              <Bell className="h-4 w-4" />
              {(uncertainCount > 0 || expiringSoonCount > 0) && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#F9B572] text-[10px] font-bold text-[#2C2208]">
                  {uncertainCount + expiringSoonCount}
                </span>
              )}
            </Link>
          </div>

          {/* Personalized Fridge Picks or Indian Veg Favorites */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#1E241E]">
                {personalizedMatches.length > 0 ? "Personalized For You" : "Indian Veg Favorites"}
              </h2>
              <Link href="/recipes" className="text-xs font-semibold text-[#2D6A4F] hover:underline">
                View all
              </Link>
            </div>

            <div className="space-y-2.5">
              {(personalizedMatches.length > 0 ? personalizedMatches : popularRecipes).map(
                (recipe) => {
                  const matched = isMatchedRecipe(recipe) ? recipe : null;
                  return (
                    <div
                      key={recipe.id}
                      className="flex items-center gap-3 rounded-2xl border border-[#EAE6DC] bg-[#F8F5EE]/70 p-2.5 transition hover:border-[#C2EB74] hover:bg-white"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={recipe.image_url}
                        alt={recipe.title}
                        className="h-14 w-14 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/recipes/${recipe.id}`}
                          className="block truncate text-xs font-bold text-[#1E241E] hover:text-[#2D6A4F]"
                        >
                          {recipe.title}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#636B65]">
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="h-3 w-3" />
                            {recipe.cooking_time_minutes}m
                          </span>
                          {matched ? (
                            <span className="rounded-md bg-[#EAF5DF] px-1.5 py-0.5 font-bold text-[#1B4332]">
                              {Math.round(matched.match_score)}% match
                            </span>
                          ) : (
                            <span className="rounded-md bg-[#FDE28A]/80 px-1.5 py-0.5 font-semibold text-[#4A3604]">
                              {recipe.cuisine}
                            </span>
                          )}
                          {matched && (matched.expiring_match_count ?? 0) > 0 && (
                            <span className="rounded-md bg-[#FFF3DB] px-1.5 py-0.5 font-bold text-[#8A4B08]">
                              Expiring
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleQuickAddToPlan(recipe)}
                        title="Quick add to Monday meal plan"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#C2EB74] text-[#1E241E] transition hover:bg-[#B2DF5C]"
                      >
                        {addedId === recipe.id ? (
                          <Check className="h-4 w-4 text-[#1B4332]" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  );
                }
              )}
            </div>
          </section>

          {/* Recommended Quick Breakfasts */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#1E241E]">Quick Breakfasts</h2>
              <Link href="/planner" className="text-xs font-semibold text-[#2D6A4F] hover:underline">
                Planner
              </Link>
            </div>

            <div className="space-y-2.5">
              {quickPicks.map((recipe) => (
                <div
                  key={recipe.id}
                  className="rounded-2xl border border-[#EAE6DC] bg-[#F8F5EE]/70 p-3 transition hover:border-[#C2EB74] hover:bg-white"
                >
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={recipe.image_url}
                      alt={recipe.title}
                      className="h-12 w-12 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/recipes/${recipe.id}`}
                        className="block truncate text-xs font-bold text-[#1E241E] hover:text-[#2D6A4F]"
                      >
                        {recipe.title}
                      </Link>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="rounded-md bg-[#EAF5DF] px-2 py-0.5 text-[10px] font-bold text-[#1B4332]">
                          {recipe.meal_category}
                        </span>
                        {recipe.is_vegetarian && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#2D6A4F]">
                            <Leaf className="h-3 w-3" />
                            Veg
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleQuickAddToPlan(recipe)}
                      title="Quick add to Monday breakfast"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#C2EB74] text-[#1E241E] transition hover:bg-[#B2DF5C]"
                    >
                      {addedId === recipe.id ? (
                        <Check className="h-4 w-4 text-[#1B4332]" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-[#EAE6DC] pt-2 text-[11px] text-[#636B65]">
                    <span>{recipe.cooking_time_minutes} min</span>
                    <span>{recipe.servings} servings</span>
                    <span>{recipe.is_vegetarian ? "Vegetarian" : "Egg / Non-Veg"}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
