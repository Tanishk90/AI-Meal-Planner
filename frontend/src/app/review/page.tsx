"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Database,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useFridge } from "@/components/FridgeContext";
import { DemoModeBanner, ErrorBanner } from "@/components/StatusBanner";
import { ApiError, saveFridgeInventory } from "@/lib/api";
import type { ConfidenceLevel, DetectedIngredient, FridgeIngredientInput } from "@/lib/types";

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

function ConfidencePill({
  confidence,
  score,
}: {
  confidence: ConfidenceLevel;
  score?: number | null;
}) {
  const pct = typeof score === "number" ? ` (${Math.round(score * 100)}%)` : "";
  if (confidence === "high") {
    return (
      <span className="rounded-lg bg-[#EAF5DF] px-2.5 py-1 text-[11px] font-bold text-[#1B4332]">
        High confidence{pct}
      </span>
    );
  }
  if (confidence === "medium") {
    return (
      <span className="rounded-lg bg-[#FDE28A] px-2.5 py-1 text-[11px] font-bold text-[#4A3604]">
        Medium confidence{pct}
      </span>
    );
  }
  return (
    <span className="rounded-lg bg-[#F9B572]/80 px-2.5 py-1 text-[11px] font-bold text-[#3B2106]">
      Low confidence{pct}
    </span>
  );
}

export default function ReviewPage() {
  const router = useRouter();
  const {
    photoPreviewUrl,
    ingredients,
    setIngredients,
    setConfirmedIngredients,
    inventoryItems,
    syncInventoryResponse,
    isDemoMode,
    demoNotice,
    scanProvider,
    bumpPlannerVersion,
  } = useFridge();

  const [newItem, setNewItem] = useState("");
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; isNetwork: boolean } | null>(null);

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
    setSaveSuccess(null);
    const created: DetectedIngredient = {
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed,
      normalized_name: trimmed.toLowerCase(),
      confidence: "high",
      confidence_score: 1.0,
      uncertain: false,
      note: null,
      expires_on: null,
    };
    setIngredients((prev) => [...prev, created]);
    setNewItem("");
  };

  const handleRename = (id: string, nextName: string) => {
    setSaveSuccess(null);
    setIngredients((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, name: nextName, normalized_name: nextName.toLowerCase().trim() }
          : item
      )
    );
  };

  const handleExpiryChange = (id: string, dateValue: string) => {
    setSaveSuccess(null);
    setIngredients((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, expires_on: dateValue ? dateValue : null } : item
      )
    );
  };

  const handleConfirmUncertain = (id: string) => {
    setSaveSuccess(null);
    setIngredients((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              uncertain: false,
              confidence: "high",
              confidence_score: 1.0,
              note: null,
            }
          : item
      )
    );
  };

  const handleRemove = (id: string) => {
    setSaveSuccess(null);
    setIngredients((prev) => prev.filter((item) => item.id !== id));
  };

  const persistInventory = async (): Promise<string[] | null> => {
    const validItems = ingredients.filter((item) => item.name.trim().length > 0);
    if (validItems.length === 0) {
      setValidationMsg("Add at least one ingredient before searching for recipes.");
      return null;
    }
    setValidationMsg(null);
    setSaveError(null);
    setSaving(true);

    const source: "ai" | "demo" | "manual" = isDemoMode
      ? "demo"
      : scanProvider
        ? "ai"
        : "manual";

    const payload: FridgeIngredientInput[] = validItems.map((item) => ({
      name: item.name.trim(),
      confidence: item.confidence,
      confidence_score: item.confidence_score ?? null,
      uncertain: item.uncertain,
      note: item.note ?? null,
      expires_on: item.expires_on ?? null,
      source: item.id.startsWith("manual-") ? "manual" : source,
    }));

    try {
      const saved = await saveFridgeInventory(payload);
      syncInventoryResponse(saved);
      bumpPlannerVersion();
      setSaveSuccess(`Saved ${saved.total_items} fridge ingredients to your database.`);
      return saved.items.map((i) => i.name);
    } catch (err) {
      if (err instanceof ApiError) {
        setSaveError({ message: err.message, isNetwork: err.isNetworkError });
      } else {
        setSaveError({
          message: "Could not save fridge ingredients to the database.",
          isNetwork: false,
        });
      }
      // Fall back to client confirmed state so the user isn't blocked if backend is offline
      const names = validItems.map((i) => i.name.trim());
      setConfirmedIngredients(names);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOnly = async () => {
    await persistInventory();
  };

  const handleFindMeals = async () => {
    const savedNames = await persistInventory();
    if (savedNames) {
      router.push("/recipes");
    }
  };

  const uncertainCount = ingredients.filter((item) => item.uncertain).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2D6A4F] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to photo upload
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold text-[#1E241E] sm:text-3xl">
            Confirm Your Fridge Ingredients
          </h1>
          <p className="mt-1 text-sm text-[#5C6460]">
            Review detection confidence, rename or remove items, optionally set a{" "}
            <span className="font-semibold text-[#1E241E]">Use by</span> date, and save to
            PostgreSQL. AI never guesses quantities, freshness, or safety from a photo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveOnly}
            className="inline-flex items-center gap-2 rounded-xl border border-[#DED8C8] bg-white px-4 py-2.5 text-sm font-bold text-[#1E241E] transition hover:bg-[#EFECE3] disabled:opacity-60"
          >
            <Database className="h-4 w-4 text-[#2D6A4F]" />
            Save inventory
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleFindMeals}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C2EB74] px-5 py-2.5 text-sm font-bold text-[#1E241E] shadow-xs transition hover:bg-[#B2DF5C] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            Save &amp; Find meals ({ingredients.filter((i) => i.name.trim()).length})
          </button>
        </div>
      </div>

      {isDemoMode && <DemoModeBanner notice={demoNotice} />}

      {saveError && (
        <ErrorBanner
          title={saveError.isNetwork ? "Cannot reach backend API" : "Could not save inventory"}
          message={saveError.message}
          isNetworkError={saveError.isNetwork}
        />
      )}

      {saveSuccess && (
        <div className="flex items-center gap-2 rounded-2xl border border-[#C2EB74] bg-[#EAF5DF] px-4 py-3 text-sm font-semibold text-[#1B4332]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{saveSuccess}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Photo preview column */}
        <div className="lg:col-span-5">
          <div className="rounded-3xl border border-[#EAE6DC] bg-[#F8F5EE] p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wide text-[#5C6460]">
                Fridge Photo Preview
              </h2>
              {inventoryItems.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF5DF] px-2.5 py-0.5 text-[11px] font-bold text-[#1B4332]">
                  <Database className="h-3 w-3" />
                  {inventoryItems.length} in DB
                </span>
              )}
            </div>

            {photoPreviewUrl ? (
              <div className="mt-3 overflow-hidden rounded-2xl border border-[#EAE6DC] bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoPreviewUrl}
                  alt="Uploaded fridge preview"
                  className="max-h-96 w-full object-contain"
                />
              </div>
            ) : (
              <div className="mt-3 rounded-2xl border border-dashed border-[#D6D0C1] bg-white p-8 text-center">
                <p className="text-sm font-bold text-[#1E241E]">No active scan photo</p>
                <p className="mt-1 text-xs text-[#5C6460]">
                  {inventoryItems.length > 0
                    ? "Your saved fridge inventory from PostgreSQL is loaded on the right."
                    : "Upload a fridge photo on the dashboard or add ingredients manually."}
                </p>
                <Link
                  href="/"
                  className="mt-4 inline-flex rounded-xl bg-[#C2EB74] px-4 py-2 text-xs font-bold text-[#1E241E] hover:bg-[#B2DF5C]"
                >
                  Upload a photo
                </Link>
              </div>
            )}

            <div className="mt-4 rounded-2xl border border-[#EAE6DC] bg-white p-3.5 text-xs text-[#5C6460]">
              <p className="font-bold text-[#1E241E]">Detection &amp; Expiry Policy</p>
              <p className="mt-1 leading-relaxed">
                AI detection only estimates visible food labels and confidence. Set optional{" "}
                <span className="font-semibold text-[#1E241E]">Use by</span> dates yourself after
                checking package labels in person.
              </p>
            </div>
          </div>
        </div>

        {/* Editable ingredient list column */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-3xl border border-[#EAE6DC] bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-[#1E241E]">
                Fridge Inventory ({ingredients.length})
              </h2>
              {uncertainCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FDE28A] px-3 py-1 text-xs font-bold text-[#4A3604]">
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
                className="flex-1 rounded-xl border border-[#E5E0D3] bg-[#F8F5EE] px-3.5 py-2.5 text-sm text-[#1E241E] placeholder-[#8A8379] focus:border-[#2D6A4F] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D6A4F] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1B4332]"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </form>

            {validationMsg && (
              <p className="mt-2 text-xs font-semibold text-red-700">{validationMsg}</p>
            )}

            {/* Quick-add pantry staples */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-[#5C6460]">Quick add:</span>
              {QUICK_STAPLES.map((staple) => (
                <button
                  key={staple}
                  type="button"
                  onClick={() => handleAddIngredient(staple)}
                  className="rounded-full border border-[#E5E0D3] bg-[#F8F5EE] px-2.5 py-1 text-xs font-semibold text-[#37423C] hover:border-[#C2EB74] hover:bg-[#EAF5DF]"
                >
                  + {staple}
                </button>
              ))}
            </div>

            {/* Ingredient rows */}
            {ingredients.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-[#D6D0C1] bg-[#F8F5EE] p-6 text-center text-sm text-[#5C6460]">
                No ingredients yet. Add items above or tap any quick-add staple to begin.
              </div>
            ) : (
              <ul className="mt-5 space-y-2.5">
                {ingredients.map((item) => (
                  <li
                    key={item.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      item.uncertain
                        ? "border-[#F9B572] bg-[#FFF8EB]"
                        : "border-[#EAE6DC] bg-[#F8F5EE]/75"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => handleRename(item.id, e.target.value)}
                        aria-label={`Ingredient name ${item.name}`}
                        className="min-w-[150px] flex-1 rounded-xl border border-[#DED8C8] bg-white px-3 py-1.5 text-sm font-bold text-[#1E241E] focus:border-[#2D6A4F] focus:outline-none"
                      />

                      <ConfidencePill
                        confidence={item.confidence}
                        score={item.confidence_score}
                      />

                      {item.uncertain ? (
                        <button
                          type="button"
                          onClick={() => handleConfirmUncertain(item.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#C2EB74] px-2.5 py-1.5 text-xs font-bold text-[#1E241E] hover:bg-[#B2DF5C]"
                          title="Mark as confirmed"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Confirm
                        </button>
                      ) : (
                        <span className="rounded-xl bg-white px-2.5 py-1 text-xs font-semibold text-[#2D6A4F] border border-[#E5E0D3]">
                          Confirmed
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRemove(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="rounded-xl p-1.5 text-[#6A5D52] hover:bg-red-100 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <label className="inline-flex items-center gap-1.5 text-[#5C6460]">
                        <CalendarClock className="h-3.5 w-3.5 text-[#2D6A4F]" />
                        <span className="font-semibold">Use by (optional):</span>
                        <input
                          type="date"
                          value={item.expires_on ?? ""}
                          onChange={(e) => handleExpiryChange(item.id, e.target.value)}
                          aria-label={`Use by date for ${item.name}`}
                          className="rounded-lg border border-[#DED8C8] bg-white px-2 py-1 text-xs font-medium text-[#1E241E] focus:border-[#2D6A4F] focus:outline-none"
                        />
                      </label>

                      {item.uncertain && (
                        <p className="flex items-center gap-1 text-xs font-medium text-[#8A4B08]">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {item.note || "Needs review — rename or remove if incorrect."}
                          </span>
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2.5 border-t border-[#EAE6DC] pt-4">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveOnly}
                className="inline-flex items-center gap-2 rounded-xl border border-[#DED8C8] bg-white px-4 py-2.5 text-sm font-bold text-[#1E241E] hover:bg-[#EFECE3] disabled:opacity-60"
              >
                <Database className="h-4 w-4 text-[#2D6A4F]" />
                Save inventory
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={handleFindMeals}
                className="inline-flex items-center gap-2 rounded-xl bg-[#C2EB74] px-6 py-2.5 text-sm font-bold text-[#1E241E] shadow-xs transition hover:bg-[#B2DF5C] disabled:opacity-60"
              >
                <Search className="h-4 w-4" />
                Save &amp; Find meals
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
