"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  LayoutGrid,
  Leaf,
  List,
  Sparkles,
  Utensils,
} from "lucide-react";
import { useFridge } from "@/components/FridgeContext";
import { RecipeCard } from "@/components/RecipeCard";
import { DemoModeBanner, ErrorBanner, LoadingState } from "@/components/StatusBanner";
import { UploadDropzone } from "@/components/UploadDropzone";
import {
  addToMealPlan,
  ApiError,
  getHealth,
  listRecipes,
  matchRecipes,
  saveRecipe,
  scanFridgePhoto,
  unsaveRecipe,
} from "@/lib/api";
import type { HealthResponse, MatchedRecipe, RecipeSummary } from "@/lib/types";

type CategoryTab = "All" | "Breakfast" | "Lunch/Dinner" | "Indian";

export default function HomePage() {
  const router = useRouter();
  const {
    photoPreviewUrl,
    setPhotoPreviewUrl,
    ingredients,
    setIngredients,
    confirmedIngredients,
    setConfirmedIngredients,
    inventoryItems,
    expiringSoonCount,
    setIsDemoMode,
    setDemoNotice,
    setScanProvider,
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

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<{ message: string; isNetwork: boolean } | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [backendUnreachable, setBackendUnreachable] = useState<string | null>(null);

  const [recipes, setRecipes] = useState<(MatchedRecipe | RecipeSummary)[]>([]);
  const [allCount, setAllCount] = useState(38);
  const [indianVegCount, setIndianVegCount] = useState(15);
  const [quickCount, setQuickCount] = useState(0);
  const [loadingMenu, setLoadingMenu] = useState(true);

  const [categoryTab, setCategoryTab] = useState<CategoryTab>("All");
  const [vegetarianOnly, setVegetarianOnly] = useState(false);
  const [maxCookingTime, setMaxCookingTime] = useState<number | null>(null);
  const [prioritizeExpiring, setPrioritizeExpiring] = useState(false);
  const [layoutMode, setLayoutMode] = useState<"list" | "grid">("list");
  const [sortBy, setSortBy] = useState<"best" | "time">("best");
  const [recentlyPlannedId, setRecentlyPlannedId] = useState<number | null>(null);

  const loadDashboardData = useCallback(async () => {
    const [healthRes, allList] = await Promise.all([getHealth(), listRecipes()]);
    let displayed: (MatchedRecipe | RecipeSummary)[] = allList;
    if (activeIngredients.length > 0) {
      const matchedRes = await matchRecipes({
        ingredients: activeIngredients,
        vegetarianOnly: false,
        maxCookingTime: null,
        prioritizeExpiring,
      });
      displayed = matchedRes.recipes;
    }
    return { healthRes, allList, displayed };
  }, [activeIngredients, prioritizeExpiring]);

  useEffect(() => {
    let cancelled = false;
    loadDashboardData()
      .then(({ healthRes, allList, displayed }) => {
        if (cancelled) return;
        setHealth(healthRes);
        setBackendUnreachable(null);
        setAllCount(allList.length);
        setIndianVegCount(allList.filter((r) => r.cuisine === "Indian" && r.is_vegetarian).length);
        setQuickCount(allList.filter((r) => r.cooking_time_minutes <= 20).length);
        setRecipes(displayed);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError) {
          setBackendUnreachable(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMenu(false);
      });

    return () => {
      cancelled = true;
    };
  }, [loadDashboardData]);

  const runScanWithFile = async (file: File) => {
    setScanError(null);
    setIsScanning(true);
    try {
      const result = await scanFridgePhoto(file);
      setIngredients(result.ingredients);
      setConfirmedIngredients(result.ingredients.map((item) => item.name));
      setIsDemoMode(result.is_demo);
      setDemoNotice(result.notice ?? null);
      setScanProvider(result.provider);
      router.push("/review");
    } catch (err) {
      if (err instanceof ApiError) {
        setScanError({ message: err.message, isNetwork: err.isNetworkError });
      } else {
        setScanError({
          message: "Unexpected error while scanning the photo. Please try again.",
          isNetwork: false,
        });
      }
    } finally {
      setIsScanning(false);
    }
  };

  const handleScanClick = async () => {
    if (!selectedFile) {
      setScanError({
        message: "Please drop or choose a JPG, PNG, or WebP fridge photo first.",
        isNetwork: false,
      });
      return;
    }
    await runScanWithFile(selectedFile);
  };

  const handleSampleDemoScan = async () => {
    setScanError(null);
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 300;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#F3ECE1";
      ctx.fillRect(0, 0, 480, 300);
      ctx.fillStyle = "#2D6A4F";
      ctx.fillRect(28, 28, 424, 244);
      ctx.fillStyle = "#FDFCF8";
      ctx.font = "bold 24px sans-serif";
      ctx.fillText("Sample Fridge Snapshot", 95, 142);
      ctx.font = "16px sans-serif";
      ctx.fillText("Tomato • Paneer • Spinach • Eggs • Milk", 85, 178);
    }
    const dataUrl = canvas.toDataURL("image/png");
    setPhotoPreviewUrl(dataUrl);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;
    const file = new File([blob], "sample-fridge.png", { type: "image/png" });
    setSelectedFile(file);
    await runScanWithFile(file);
  };

  const handleToggleSave = async (recipe: RecipeSummary) => {
    try {
      const res = recipe.is_saved
        ? await unsaveRecipe(recipe.id)
        : await saveRecipe(recipe.id);
      setRecipes((prev) =>
        prev.map((r) => (r.id === recipe.id ? { ...r, is_saved: res.is_saved } : r))
      );
      bumpPlannerVersion();
    } catch (err) {
      if (err instanceof ApiError) {
        setScanError({ message: err.message, isNetwork: err.isNetworkError });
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
      setRecipes((prev) =>
        prev.map((r) => (r.id === recipe.id ? { ...r, is_saved: true } : r))
      );
      bumpPlannerVersion();
      setTimeout(() => setRecentlyPlannedId((cur) => (cur === recipe.id ? null : cur)), 1800);
    } catch (err) {
      if (err instanceof ApiError) {
        setScanError({ message: err.message, isNetwork: err.isNetworkError });
      }
    }
  };

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = recipes.filter((r) => {
      if (categoryTab === "Breakfast" && r.meal_category !== "Breakfast") return false;
      if (categoryTab === "Lunch/Dinner" && r.meal_category !== "Lunch/Dinner") return false;
      if (categoryTab === "Indian" && r.cuisine !== "Indian") return false;
      if (vegetarianOnly && !r.is_vegetarian) return false;
      if (maxCookingTime && r.cooking_time_minutes > maxCookingTime) return false;
      if (q) {
        const hay = `${r.title} ${r.cuisine} ${r.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "time") {
      return [...list].sort((a, b) => a.cooking_time_minutes - b.cooking_time_minutes);
    }
    return list;
  }, [recipes, categoryTab, vegetarianOnly, maxCookingTime, searchQuery, sortBy]);

  const highMatchCount = useMemo(
    () =>
      recipes.filter((r) => "match_score" in r && r.match_score >= 70).length,
    [recipes]
  );

  const needsReviewCount = useMemo(
    () => ingredients.filter((i) => i.uncertain).length,
    [ingredients]
  );

  return (
    <div className="space-y-6">
      {backendUnreachable && (
        <ErrorBanner
          title="Backend server unreachable"
          message={backendUnreachable}
          isNetworkError
        />
      )}

      {!backendUnreachable && health && !health.ai_configured && <DemoModeBanner />}

      {expiringItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F9B572] bg-[#FFF8EB] p-4 shadow-xs">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F9B572]/35 text-[#8A4B08]">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#3B2106]">
                {expiringItems.length} ingredient{expiringItems.length === 1 ? "" : "s"} expiring soon
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {expiringItems.map((item) => {
                  const days = item.days_until_expiry ?? 0;
                  const label =
                    days < 0
                      ? "Expired"
                      : days === 0
                        ? "Today"
                        : days === 1
                          ? "Tomorrow"
                          : `In ${days}d`;
                  return (
                    <span
                      key={item.id}
                      className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#6E3906] border border-[#F9B572]/60"
                    >
                      {item.name} • {label}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPrioritizeExpiring((prev) => !prev)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                prioritizeExpiring
                  ? "bg-[#2D6A4F] text-white"
                  : "bg-[#C2EB74] text-[#1E241E] hover:bg-[#B2DF5C]"
              }`}
            >
              {prioritizeExpiring ? "Prioritizing expiring ✓" : "Prioritize expiring meals"}
            </button>
            <Link
              href="/review"
              className="rounded-xl border border-[#DED8C8] bg-white px-3 py-2 text-xs font-bold text-[#1E241E] hover:bg-[#EFECE3]"
            >
              Manage dates
            </Link>
          </div>
        </div>
      )}

      {scanError && (
        <ErrorBanner
          title={scanError.isNetwork ? "Cannot reach backend API" : "Upload or scan failed"}
          message={scanError.message}
          isNetworkError={scanError.isNetwork}
        />
      )}

      {/* Featured Fridge Scanner + 4 Stacked Metric Cards (Nutrigo top row layout) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#1E241E]">Featured Fridge Scanner</h2>
          {activeIngredients.length > 0 && (
            <Link href="/review" className="text-xs font-semibold text-[#2D6A4F] hover:underline">
              Edit {activeIngredients.length} fridge ingredients →
            </Link>
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          {/* Main Featured Card */}
          <div className="grid gap-5 rounded-3xl border border-[#EAE6DC] bg-[#F8F5EE] p-5 lg:col-span-9 md:grid-cols-12">
            <div className="md:col-span-6">
              <UploadDropzone
                previewUrl={photoPreviewUrl}
                selectedFile={selectedFile}
                isScanning={isScanning}
                onFileSelected={(file, previewDataUrl) => {
                  setScanError(null);
                  setSelectedFile(file);
                  setPhotoPreviewUrl(previewDataUrl);
                }}
                onClear={() => {
                  setSelectedFile(null);
                  setPhotoPreviewUrl(null);
                  setScanError(null);
                }}
                onScan={handleScanClick}
                onValidationError={(msg) => setScanError({ message: msg, isNetwork: false })}
              />
            </div>

            <div className="flex flex-col justify-between space-y-4 md:col-span-6">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-[#FDE28A] px-2.5 py-1 text-xs font-bold text-[#4A3604]">
                    Photo to Meal
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2D6A4F]">
                    <Sparkles className="h-3.5 w-3.5" />
                    {health?.ai_configured ? "AI Vision Ready" : "Demo Mode Ready"}
                  </span>
                </div>

                <h3 className="text-xl font-extrabold leading-snug text-[#1E241E]">
                  Turn visible fridge ingredients into meals you can cook right now.
                </h3>

                <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-[#5C6460]">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#2D6A4F]" />
                    <span>Editable list</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#2D6A4F]" />
                    <span>Match % ranking</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#2D6A4F]" />
                    <span>Indian veg &amp; breakfasts</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#2D6A4F]" />
                    <span>Weekly shopping list</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={handleScanClick}
                  className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#C2EB74] px-4 py-2.5 text-sm font-bold text-[#1E241E] shadow-xs transition hover:bg-[#B2DF5C] disabled:opacity-60"
                >
                  <Camera className="h-4 w-4 shrink-0" />
                  {isScanning ? "Scanning..." : "Scan your fridge"}
                </button>

                <button
                  type="button"
                  disabled={isScanning}
                  onClick={handleSampleDemoScan}
                  className="whitespace-nowrap rounded-xl border border-[#DED8C8] bg-white px-3.5 py-2.5 text-xs font-bold text-[#1E241E] transition hover:bg-[#EFECE3] disabled:opacity-60"
                >
                  Sample scan
                </button>
              </div>
            </div>
          </div>

          {/* 4 Colored Summary Tiles (Nutrigo right-edge stack) */}
          <div className="grid grid-cols-2 gap-2.5 lg:col-span-3 lg:grid-cols-1">
            <div className="flex items-center gap-3 rounded-2xl bg-[#C2EB74] px-4 py-3 text-[#1E241E]">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/60">
                <Utensils className="h-4 w-4 text-[#1B4332]" />
              </span>
              <div>
                <p className="text-[11px] font-semibold opacity-80">
                  {activeIngredients.length > 0 ? "High Matches (≥70%)" : "Total Recipes"}
                </p>
                <p className="text-base font-extrabold">
                  {activeIngredients.length > 0 ? `${highMatchCount} ready` : `${allCount} meals`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-[#FDE28A] px-4 py-3 text-[#3A2B04]">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/60">
                <Leaf className="h-4 w-4 text-[#2D6A4F]" />
              </span>
              <div>
                <p className="text-[11px] font-semibold opacity-80">
                  {activeIngredients.length > 0 ? "Fridge Inventory" : "Indian Veg"}
                </p>
                <p className="text-base font-extrabold">
                  {activeIngredients.length > 0
                    ? `${activeIngredients.length} ${activeIngredients.length === 1 ? "item" : "items"}${needsReviewCount > 0 ? ` (${needsReviewCount} review)` : ""}`
                    : `${indianVegCount} dishes`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-[#F9B572] px-4 py-3 text-[#3B2106]">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/60">
                {activeIngredients.length > 0 ? (
                  <AlertTriangle className="h-4 w-4 text-[#7C3A06]" />
                ) : (
                  <Clock className="h-4 w-4 text-[#7C3A06]" />
                )}
              </span>
              <div>
                <p className="text-[11px] font-semibold opacity-80">
                  {activeIngredients.length > 0 ? "Expiring Soon" : "Quick ≤20m"}
                </p>
                <p className="text-base font-extrabold">
                  {activeIngredients.length > 0
                    ? `${expiringSoonCount} ${expiringSoonCount === 1 ? "item" : "items"}`
                    : `${quickCount} recipes`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-[#EAE6DC] bg-[#F1F3F5] px-4 py-3 text-[#1E241E]">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white">
                <Sparkles className="h-4 w-4 text-[#2D6A4F]" />
              </span>
              <div>
                <p className="text-[11px] font-semibold text-[#5C6460]">Quick ≤20m</p>
                <p className="text-base font-extrabold">{quickCount} recipes</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* All Menu / Recipe Matches Section (Nutrigo All Menu layout) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#1E241E]">
            {activeIngredients.length > 0 ? "All Matching Recipes" : "All Menu"}
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {expiringSoonCount > 0 && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#F9B572] bg-[#FFF8EB] px-3 py-1.5 text-xs font-bold text-[#8A4B08]">
                <input
                  type="checkbox"
                  checked={prioritizeExpiring}
                  onChange={(e) => setPrioritizeExpiring(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#8A4B08]"
                />
                Use expiring first
              </label>
            )}

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5E0D3] bg-[#F8F5EE] px-3 py-1.5 text-xs font-semibold text-[#37423C]">
              <input
                type="checkbox"
                checked={vegetarianOnly}
                onChange={(e) => setVegetarianOnly(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#2D6A4F]"
              />
              Vegetarian
            </label>

            <select
              aria-label="Max cooking time"
              value={maxCookingTime ?? ""}
              onChange={(e) => setMaxCookingTime(e.target.value ? Number(e.target.value) : null)}
              className="rounded-xl border border-[#E5E0D3] bg-[#F8F5EE] px-3 py-1.5 text-xs font-semibold text-[#37423C]"
            >
              <option value="">Any time</option>
              <option value="15">≤ 15 min</option>
              <option value="20">≤ 20 min</option>
              <option value="30">≤ 30 min</option>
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
          </div>
        </div>

        {/* Category Pills + Sort */}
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

          <div className="flex items-center gap-2 text-xs text-[#636B65]">
            <span>Sort by:</span>
            <select
              aria-label="Sort recipes"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "best" | "time")}
              className="rounded-xl border border-[#E5E0D3] bg-[#F8F5EE] px-2.5 py-1.5 font-semibold text-[#1E241E]"
            >
              <option value="best">
                {activeIngredients.length > 0 ? "Match Score" : "Recommended"}
              </option>
              <option value="time">Cooking Time</option>
            </select>
          </div>
        </div>

        {loadingMenu ? (
          <LoadingState message="Loading Fridge to Feast menu..." />
        ) : filteredMenu.length === 0 ? (
          <div className="rounded-2xl border border-[#EAE6DC] bg-[#F8F5EE] px-6 py-10 text-center">
            <p className="text-sm font-bold text-[#1E241E]">No recipes match those filters</p>
            <p className="mt-1 text-xs text-[#636B65]">
              Reset your search or filters to view all 38 recipes.
            </p>
          </div>
        ) : layoutMode === "grid" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredMenu.slice(0, 9).map((recipe) => (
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
            {filteredMenu.slice(0, 8).map((recipe) => (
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

        {filteredMenu.length > 8 && (
          <div className="flex justify-center pt-2">
            <Link
              href="/recipes"
              className="rounded-xl border border-[#E5E0D3] bg-[#F8F5EE] px-5 py-2.5 text-xs font-bold text-[#1E241E] hover:bg-[#EFECE3]"
            >
              View all {filteredMenu.length} recipes →
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
