"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useFridge } from "@/components/FridgeContext";
import { DemoModeBanner } from "@/components/StatusBanner";
import type { DetectedIngredient } from "@/lib/types";

const QUICK_STAPLES = [
  "Tomato",
  "Onion",
  "Garlic",
  "Spinach",
  "Paneer",
  "Egg",
  "Milk",
  "Rice",
  "Oats",
  "Oil",
];

export default function ReviewPage() {
  const router = useRouter();
  const {
    photoPreviewUrl,
    ingredients,
    setIngredients,
    setConfirmedIngredients,
    isDemoMode,
    demoNotice,
  } = useFridge();

  const [newItem, setNewItem] = useState("");
  const [validationMsg, setValidationMsg] = useState<string | null>(null);

  const handleAddIngredient = (rawName: string) => {
    const trimmed = rawName.trim();
    if (!trimmed) return;
    const exists = ingredients.some(
      (item) => item.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      setValidationMsg(`"${trimmed}" is already in your list.`);
      return;
    }
    setValidationMsg(null);
    const created: DetectedIngredient = {
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed,
      normalized_name: trimmed.toLowerCase(),
      confidence: "high",
      uncertain: false,
      note: null,
    };
    setIngredients((prev) => [...prev, created]);
    setNewItem("");
  };

  const handleRename = (id: string, nextName: string) => {
    setIngredients((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, name: nextName, normalized_name: nextName.toLowerCase().trim() }
          : item
      )
    );
  };

  const handleConfirmUncertain = (id: string) => {
    setIngredients((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, uncertain: false, confidence: "high", note: null }
          : item
      )
    );
  };

  const handleRemove = (id: string) => {
    setIngredients((prev) => prev.filter((item) => item.id !== id));
  };

  const handleFindMeals = () => {
    const cleaned = ingredients
      .map((item) => item.name.trim())
      .filter((name) => name.length > 0);
    if (cleaned.length === 0) {
      setValidationMsg("Add at least one ingredient before searching for recipes.");
      return;
    }
    setConfirmedIngredients(cleaned);
    router.push("/recipes");
  };

  const uncertainCount = ingredients.filter((item) => item.uncertain).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2D6A4F] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to photo upload
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold text-[#1F2924] sm:text-3xl">
            Confirm Your Fridge Ingredients
          </h1>
          <p className="mt-1 text-sm text-[#5C6460]">
            Add, rename, or remove items below. Uncertain detections are highlighted so you can
            verify what&apos;s actually in your fridge—we never guess quantities, freshness, or safety.
          </p>
        </div>

        <button
          type="button"
          onClick={handleFindMeals}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D6A4F] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1B4332]"
        >
          <Search className="h-4 w-4" />
          Find meals ({ingredients.filter((i) => i.name.trim()).length})
        </button>
      </div>

      {isDemoMode && <DemoModeBanner notice={demoNotice} />}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Photo preview column */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-[#E5DCCD] bg-white p-4 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[#5C6460]">
              Fridge Photo Preview
            </h2>
            {photoPreviewUrl ? (
              <div className="mt-3 overflow-hidden rounded-xl border border-[#E5DCCD] bg-[#F3ECE1]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoPreviewUrl}
                  alt="Uploaded fridge preview"
                  className="max-h-96 w-full object-contain"
                />
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-dashed border-[#D6CBB8] bg-[#FAF6F0] p-8 text-center">
                <p className="text-sm font-medium text-[#37423C]">No photo uploaded yet</p>
                <p className="mt-1 text-xs text-[#5C6460]">
                  You can upload a fridge photo on the home page or add ingredients manually on the
                  right.
                </p>
                <Link
                  href="/"
                  className="mt-4 inline-flex rounded-xl bg-[#2D6A4F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B4332]"
                >
                  Upload a photo
                </Link>
              </div>
            )}

            <div className="mt-4 rounded-xl bg-[#FAF6F0] p-3 text-xs text-[#5C6460]">
              <p className="font-semibold text-[#37423C]">Visual detection note</p>
              <p className="mt-1">
                Only visible food names are detected. Please double-check item labels, quantities,
                and freshness in person before cooking.
              </p>
            </div>
          </div>
        </div>

        {/* Editable ingredient list column */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-[#E5DCCD] bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#1F2924]">
                Detected &amp; Added Ingredients ({ingredients.length})
              </h2>
              {uncertainCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {uncertainCount} need review
                </span>
              )}
            </div>

            {/* Add ingredient form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddIngredient(newItem);
              }}
              className="mt-4 flex gap-2"
            >
              <input
                type="text"
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                placeholder="Add an ingredient (e.g., Paneer, Rice, Lemon)"
                className="flex-1 rounded-xl border border-[#D6CBB8] bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-[#1F2924] placeholder-[#8A8379] focus:border-[#2D6A4F] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D6A4F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1B4332]"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </form>

            {validationMsg && (
              <p className="mt-2 text-xs font-medium text-red-700">{validationMsg}</p>
            )}

            {/* Quick-add pantry staples */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-[#5C6460]">Quick add:</span>
              {QUICK_STAPLES.map((staple) => (
                <button
                  key={staple}
                  type="button"
                  onClick={() => handleAddIngredient(staple)}
                  className="rounded-full border border-[#E5DCCD] bg-[#FAF6F0] px-2.5 py-1 text-xs font-medium text-[#37423C] hover:border-[#2D6A4F] hover:bg-[#E8F3EC]"
                >
                  + {staple}
                </button>
              ))}
            </div>

            {/* Ingredient rows */}
            {ingredients.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-[#D6CBB8] bg-[#FAF6F0] p-6 text-center text-sm text-[#5C6460]">
                No ingredients yet. Add items above or tap any quick-add staple to begin.
              </div>
            ) : (
              <ul className="mt-5 space-y-2.5">
                {ingredients.map((item) => (
                  <li
                    key={item.id}
                    className={`rounded-xl border p-3 transition ${
                      item.uncertain
                        ? "border-amber-300 bg-amber-50/70"
                        : "border-[#E5DCCD] bg-[#FAF6F0]/60"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => handleRename(item.id, e.target.value)}
                        aria-label={`Ingredient name ${item.name}`}
                        className="min-w-[160px] flex-1 rounded-lg border border-[#D6CBB8] bg-white px-3 py-1.5 text-sm font-medium text-[#1F2924] focus:border-[#2D6A4F] focus:outline-none"
                      />

                      {item.uncertain ? (
                        <button
                          type="button"
                          onClick={() => handleConfirmUncertain(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-200/80 px-2.5 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-300"
                          title="Mark as confirmed"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Confirm item
                        </button>
                      ) : (
                        <span className="rounded-lg bg-[#E8F3EC] px-2.5 py-1 text-xs font-semibold text-[#1B4332]">
                          Confirmed
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRemove(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="rounded-lg p-1.5 text-[#6A5D52] hover:bg-red-100 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {item.uncertain && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-900">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Needs review:{" "}
                          {item.note || "Partially visible — rename or remove if incorrect."}
                        </span>
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-6 flex justify-end border-t border-[#F0E8DC] pt-4">
              <button
                type="button"
                onClick={handleFindMeals}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2D6A4F] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1B4332]"
              >
                <Search className="h-4 w-4" />
                Find meals
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
