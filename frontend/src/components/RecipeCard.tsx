"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, Bookmark, CalendarPlus, Check, Clock, Leaf } from "lucide-react";
import type { MatchedRecipe, RecipeSummary } from "@/lib/types";

interface RecipeCardProps {
  recipe: MatchedRecipe | RecipeSummary;
  layout?: "list" | "grid";
  onToggleSave?: (recipe: RecipeSummary) => void;
  onQuickPlan?: (recipe: RecipeSummary) => void;
  recentlyPlanned?: boolean;
}

function isMatched(recipe: MatchedRecipe | RecipeSummary): recipe is MatchedRecipe {
  return "match_score" in recipe;
}

function MatchScoreMeter({ score }: { score: number }) {
  const filledBars = Math.max(1, Math.min(10, Math.round(score / 10)));
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs font-semibold text-[#5C6460]">
        Match: <strong className="text-[#1E241E]">{Math.round(score)}%</strong>
      </span>
      <div className="flex items-center gap-0.5" aria-hidden="true">
        {Array.from({ length: 10 }).map((_, idx) => (
          <span
            key={idx}
            className={`h-3.5 w-1.5 rounded-full ${
              idx < filledBars
                ? score >= 70
                  ? "bg-[#2D6A4F]"
                  : "bg-[#F29F4B]"
                : "bg-[#E6E1D5]"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export function RecipeCard({
  recipe,
  layout = "list",
  onToggleSave,
  onQuickPlan,
  recentlyPlanned = false,
}: RecipeCardProps) {
  const matched = isMatched(recipe);

  if (layout === "grid") {
    return (
      <article className="flex flex-col overflow-hidden rounded-2xl border border-[#EAE6DC] bg-[#F8F5EE]/70 transition hover:border-[#C2EB74] hover:bg-white hover:shadow-sm">
        <Link href={`/recipes/${recipe.id}`} className="relative block aspect-[16/10] bg-[#EFECE3]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={recipe.image_url}
            alt={recipe.title}
            className="h-full w-full object-cover"
          />
          {matched && (
            <span className="absolute top-3 right-3 rounded-full bg-[#C2EB74] px-3 py-1 text-xs font-bold text-[#1E241E] shadow-xs">
              {Math.round(recipe.match_score)}% match
            </span>
          )}
        </Link>

        <div className="flex flex-1 flex-col p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                <span className="rounded-md bg-[#EAF5DF] px-2 py-0.5 text-[#1B4332]">
                  {recipe.meal_category}
                </span>
                <span className="rounded-md bg-[#FDE28A]/80 px-2 py-0.5 text-[#4A3604]">
                  {recipe.cuisine}
                </span>
              </div>
              <Link
                href={`/recipes/${recipe.id}`}
                className="mt-2 block text-base font-bold text-[#1E241E] hover:text-[#2D6A4F]"
              >
                {recipe.title}
              </Link>
            </div>
            {onToggleSave && (
              <button
                type="button"
                onClick={() => onToggleSave(recipe)}
                aria-label={recipe.is_saved ? "Remove from saved recipes" : "Save recipe"}
                className={`rounded-xl border p-2 transition ${
                  recipe.is_saved
                    ? "border-[#2D6A4F] bg-[#EAF5DF] text-[#2D6A4F]"
                    : "border-[#E5E0D3] bg-white text-[#5C6460] hover:bg-[#F4F1E8]"
                }`}
              >
                <Bookmark className={`h-4 w-4 ${recipe.is_saved ? "fill-current" : ""}`} />
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#5C6460]">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-[#2D6A4F]" />
              {recipe.cooking_time_minutes} min
            </span>
            <span>•</span>
            <span>{recipe.servings} servings</span>
            <span>•</span>
            {recipe.is_vegetarian ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#2D6A4F]">
                <Leaf className="h-3.5 w-3.5" />
                Veg
              </span>
            ) : (
              <span>Egg / Non-Veg</span>
            )}
          </div>

          {matched && (
            <div className="mt-3 border-t border-[#EAE6DC] pt-3 text-xs">
              <MatchScoreMeter score={recipe.match_score} />
              {(recipe.expiring_match_count ?? 0) > 0 && (
                <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-[#FFF3DB] px-2 py-0.5 text-[11px] font-bold text-[#8A4B08]">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  Uses expiring: {recipe.expiring_ingredients_used?.join(", ")}
                </p>
              )}
              <p className="mt-1.5 text-[#5C6460]">
                {recipe.missing_ingredients.length === 0 ? (
                  <span className="font-semibold text-[#2D6A4F]">
                    All {recipe.total_required} required ingredients ready!
                  </span>
                ) : (
                  <>
                    <span className="font-semibold text-[#1E241E]">Missing:</span>{" "}
                    {recipe.missing_ingredients.join(", ")}
                  </>
                )}
              </p>
            </div>
          )}

          <div className="mt-auto flex gap-2 pt-4">
            <Link
              href={`/recipes/${recipe.id}`}
              className="flex-1 rounded-xl border border-[#E5E0D3] bg-white px-3 py-2 text-center text-xs font-bold text-[#1E241E] hover:bg-[#F4F1E8]"
            >
              Open Recipe
            </Link>
            {onQuickPlan && (
              <button
                type="button"
                onClick={() => onQuickPlan(recipe)}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#C2EB74] px-3 py-2 text-xs font-bold text-[#1E241E] hover:bg-[#B2DF5C]"
              >
                {recentlyPlanned ? <Check className="h-3.5 w-3.5" /> : <CalendarPlus className="h-3.5 w-3.5" />}
                {recentlyPlanned ? "Added" : "Add to Plan"}
              </button>
            )}
          </div>
        </div>
      </article>
    );
  }

  // Default Nutrigo-style horizontal row card
  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-[#EAE6DC] bg-[#F8F5EE]/75 p-3.5 transition hover:border-[#C2EB74] hover:bg-white sm:flex-row sm:items-center">
      <Link
        href={`/recipes/${recipe.id}`}
        className="block h-36 w-full shrink-0 overflow-hidden rounded-xl bg-[#EFECE3] sm:h-24 sm:w-36"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={recipe.image_url}
          alt={recipe.title}
          className="h-full w-full object-cover"
        />
      </Link>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <span className="rounded-lg bg-[#EAF5DF] px-2.5 py-0.5 text-[#1B4332]">
              {recipe.meal_category}
            </span>
            <span className="rounded-lg bg-[#FDE28A]/85 px-2.5 py-0.5 text-[#4A3604]">
              {recipe.cuisine}
            </span>
            {recipe.is_vegetarian ? (
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-[#2D6A4F] border border-[#E5E0D3]">
                <Leaf className="h-3 w-3" />
                Vegetarian
              </span>
            ) : (
              <span className="rounded-lg bg-white px-2 py-0.5 text-[#5C6460] border border-[#E5E0D3]">
                Egg / Non-Veg
              </span>
            )}
            {matched && (recipe.expiring_match_count ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#FFF3DB] px-2 py-0.5 text-[#8A4B08] border border-[#F9B572]/60">
                <AlertTriangle className="h-3 w-3" />
                Uses expiring: {recipe.expiring_ingredients_used?.slice(0, 2).join(", ")}
              </span>
            )}
          </div>

          {matched && <MatchScoreMeter score={recipe.match_score} />}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Link
              href={`/recipes/${recipe.id}`}
              className="block truncate text-base font-bold text-[#1E241E] hover:text-[#2D6A4F]"
            >
              {recipe.title}
            </Link>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#636B65]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-[#2D6A4F]" />
                {recipe.cooking_time_minutes} min
              </span>
              <span>{recipe.servings} servings</span>
              {matched ? (
                <span>
                  {recipe.available_count}/{recipe.total_required} ready
                  {recipe.missing_ingredients.length > 0
                    ? ` • Missing: ${recipe.missing_ingredients.slice(0, 3).join(", ")}${
                        recipe.missing_ingredients.length > 3 ? "…" : ""
                      }`
                    : " • All ready!"}
                </span>
              ) : (
                <span className="truncate">{recipe.description}</span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {onToggleSave && (
              <button
                type="button"
                onClick={() => onToggleSave(recipe)}
                aria-label={recipe.is_saved ? "Remove from saved recipes" : "Save recipe"}
                className={`rounded-xl border p-2 transition ${
                  recipe.is_saved
                    ? "border-[#2D6A4F] bg-[#EAF5DF] text-[#2D6A4F]"
                    : "border-[#E5E0D3] bg-white text-[#5C6460] hover:bg-[#F4F1E8]"
                }`}
              >
                <Bookmark className={`h-4 w-4 ${recipe.is_saved ? "fill-current" : ""}`} />
              </button>
            )}

            <Link
              href={`/recipes/${recipe.id}`}
              className="rounded-xl border border-[#E5E0D3] bg-white px-3.5 py-2 text-xs font-bold text-[#1E241E] hover:bg-[#F4F1E8]"
            >
              Open
            </Link>

            {onQuickPlan && (
              <button
                type="button"
                onClick={() => onQuickPlan(recipe)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C2EB74] px-3.5 py-2 text-xs font-bold text-[#1E241E] transition hover:bg-[#B2DF5C]"
              >
                {recentlyPlanned ? <Check className="h-3.5 w-3.5" /> : null}
                {recentlyPlanned ? "Added to Plan" : "Add to Meal Plan"}
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
