"use client";

import Link from "next/link";
import { Bookmark, CheckCircle2, Clock, Leaf, Sparkles } from "lucide-react";
import type { MatchedRecipe, RecipeSummary } from "@/lib/types";

interface RecipeCardProps {
  recipe: MatchedRecipe | RecipeSummary;
  onToggleSave?: (recipe: RecipeSummary) => void;
}

function isMatched(recipe: MatchedRecipe | RecipeSummary): recipe is MatchedRecipe {
  return "match_score" in recipe;
}

export function RecipeCard({ recipe, onToggleSave }: RecipeCardProps) {
  const matched = isMatched(recipe);

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-[#E5DCCD] bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <Link href={`/recipes/${recipe.id}`} className="relative block aspect-[16/10] bg-[#F3ECE1]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={recipe.image_url}
          alt={recipe.title}
          className="h-full w-full object-cover"
        />
        {matched && (
          <span
            className={`absolute top-3 right-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold shadow-sm ${
              recipe.match_score >= 80
                ? "bg-[#2D6A4F] text-white"
                : recipe.match_score >= 50
                  ? "bg-amber-100 text-amber-900 border border-amber-300"
                  : "bg-white/95 text-[#37423C] border border-[#E5DCCD]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {Math.round(recipe.match_score)}% match
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#5C6460]">
              <span>{recipe.cuisine}</span>
              <span>•</span>
              <span>{recipe.meal_category}</span>
            </div>
            <Link
              href={`/recipes/${recipe.id}`}
              className="mt-1 block text-lg font-bold text-[#1F2924] hover:text-[#2D6A4F]"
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
                  ? "border-[#2D6A4F] bg-[#E8F3EC] text-[#2D6A4F]"
                  : "border-[#E5DCCD] bg-white text-[#5C6460] hover:bg-[#F3ECE1]"
              }`}
            >
              <Bookmark className={`h-4 w-4 ${recipe.is_saved ? "fill-current" : ""}`} />
            </button>
          )}
        </div>

        <p className="mt-2 line-clamp-2 text-sm text-[#5C6460]">{recipe.description}</p>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#F3ECE1] px-2.5 py-1 font-medium text-[#37423C]">
            <Clock className="h-3.5 w-3.5 text-[#2D6A4F]" />
            {recipe.cooking_time_minutes} min
          </span>
          {recipe.is_vegetarian ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-[#E8F3EC] px-2.5 py-1 font-semibold text-[#1B4332]">
              <Leaf className="h-3.5 w-3.5" />
              Vegetarian
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1 font-medium text-stone-700">
              Non-Veg / Egg
            </span>
          )}
        </div>

        {matched && (
          <div className="mt-4 border-t border-[#F0E8DC] pt-3 text-xs">
            <p className="font-semibold text-[#37423C]">
              {recipe.available_count} of {recipe.total_required} required ingredients ready
            </p>
            {recipe.missing_ingredients.length === 0 ? (
              <p className="mt-1 inline-flex items-center gap-1 font-medium text-[#2D6A4F]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                You have every required ingredient!
              </p>
            ) : (
              <p className="mt-1 text-[#6A5D52]">
                <span className="font-medium text-[#37423C]">Missing:</span>{" "}
                {recipe.missing_ingredients.join(", ")}
              </p>
            )}
          </div>
        )}

        <div className="mt-auto pt-4">
          <Link
            href={`/recipes/${recipe.id}`}
            className="inline-flex w-full items-center justify-center rounded-xl bg-[#2D6A4F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1B4332]"
          >
            Open Recipe
          </Link>
        </div>
      </div>
    </article>
  );
}
