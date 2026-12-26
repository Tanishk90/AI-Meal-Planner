"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Camera, CheckCircle2, Sparkles, UtensilsCrossed } from "lucide-react";
import { useFridge } from "@/components/FridgeContext";
import { DemoModeBanner, ErrorBanner } from "@/components/StatusBanner";
import { UploadDropzone } from "@/components/UploadDropzone";
import { ApiError, getHealth, scanFridgePhoto } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";

export default function HomePage() {
  const router = useRouter();
  const {
    photoPreviewUrl,
    setPhotoPreviewUrl,
    setIngredients,
    setConfirmedIngredients,
    setIsDemoMode,
    setDemoNotice,
    setScanProvider,
  } = useFridge();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<{ message: string; isNetwork: boolean } | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [backendUnreachable, setBackendUnreachable] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getHealth()
      .then((res) => {
        if (!cancelled) {
          setHealth(res);
          setBackendUnreachable(null);
        }
      })
      .catch((err) => {
        if (!cancelled && err instanceof ApiError) {
          setBackendUnreachable(err.message);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const runScanWithFile = async (file: File) => {
    setError(null);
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
        setError({ message: err.message, isNetwork: err.isNetworkError });
      } else {
        setError({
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
      setError({
        message: "Please drop or choose a JPG, PNG, or WebP fridge photo first.",
        isNetwork: false,
      });
      return;
    }
    await runScanWithFile(selectedFile);
  };

  const handleSampleDemoScan = async () => {
    setError(null);
    // Create a small valid PNG canvas image in-browser for zero-friction testing
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 300;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#F3ECE1";
      ctx.fillRect(0, 0, 480, 300);
      ctx.fillStyle = "#2D6A4F";
      ctx.fillRect(30, 30, 420, 240);
      ctx.fillStyle = "#FAF6F0";
      ctx.font = "bold 24px sans-serif";
      ctx.fillText("Sample Fridge Snapshot", 95, 145);
      ctx.font = "16px sans-serif";
      ctx.fillText("Tomato • Paneer • Spinach • Eggs • Milk", 85, 180);
    }
    const dataUrl = canvas.toDataURL("image/png");
    setPhotoPreviewUrl(dataUrl);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;
    const file = new File([blob], "sample-fridge.png", { type: "image/png" });
    setSelectedFile(file);
    await runScanWithFile(file);
  };

  return (
    <div className="space-y-8">
      {/* Hero section */}
      <section className="grid items-center gap-8 rounded-3xl border border-[#E5DCCD] bg-gradient-to-br from-[#FFFFFF] via-[#FAF6F0] to-[#E8F3EC]/60 p-6 shadow-sm sm:p-10 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F3EC] px-3.5 py-1 text-xs font-semibold text-[#1B4332]">
            <Sparkles className="h-3.5 w-3.5" />
            AI-powered fridge meal matcher
          </span>

          <h1 className="text-3xl font-extrabold tracking-tight text-[#1F2924] sm:text-4xl">
            Turn what&apos;s in your fridge into tonight&apos;s dinner.
          </h1>

          <p className="text-base leading-relaxed text-[#5C6460]">
            Upload a fridge photo, review and edit the detected ingredients, and get ranked meal
            ideas—from quick Indian vegetarian dishes to 10-minute breakfasts—plus a weekly planner
            and shopping list.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="#fridge-upload"
              onClick={(e) => {
                if (selectedFile) {
                  e.preventDefault();
                  void handleScanClick();
                }
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2D6A4F] px-6 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-[#1B4332]"
            >
              <Camera className="h-5 w-5" />
              Scan your fridge
            </a>

            <button
              type="button"
              onClick={handleSampleDemoScan}
              disabled={isScanning}
              className="inline-flex items-center gap-2 rounded-xl border border-[#D6CBB8] bg-white px-4 py-3.5 text-sm font-semibold text-[#1F2924] transition hover:bg-[#F3ECE1] disabled:opacity-60"
            >
              Try sample fridge scan
            </button>
          </div>

          <ul className="grid gap-2 pt-2 text-sm text-[#37423C] sm:grid-cols-2">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#2D6A4F]" />
              Editable ingredient check
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#2D6A4F]" />
              Match score & missing items
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#2D6A4F]" />
              Vegetarian & quick-cook filters
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#2D6A4F]" />
              Weekly plan & shopping list
            </li>
          </ul>
        </div>

        <div id="fridge-upload" className="lg:col-span-6">
          <UploadDropzone
            previewUrl={photoPreviewUrl}
            selectedFile={selectedFile}
            isScanning={isScanning}
            onFileSelected={(file, previewDataUrl) => {
              setError(null);
              setSelectedFile(file);
              setPhotoPreviewUrl(previewDataUrl);
            }}
            onClear={() => {
              setSelectedFile(null);
              setPhotoPreviewUrl(null);
              setError(null);
            }}
            onScan={handleScanClick}
            onValidationError={(msg) => setError({ message: msg, isNetwork: false })}
          />
        </div>
      </section>

      {backendUnreachable && (
        <ErrorBanner
          title="Backend server unreachable"
          message={backendUnreachable}
          isNetworkError
        />
      )}

      {!backendUnreachable && health && !health.ai_configured && (
        <DemoModeBanner />
      )}

      {error && (
        <ErrorBanner
          title={error.isNetwork ? "Cannot reach backend API" : "Upload or scan failed"}
          message={error.message}
          isNetworkError={error.isNetwork}
        />
      )}

      {/* Quick navigation cards */}
      <section className="grid gap-4 sm:grid-cols-3">
        <Link
          href="/review"
          className="rounded-2xl border border-[#E5DCCD] bg-white p-5 shadow-sm transition hover:border-[#2D6A4F]"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2D6A4F]">Step 1–2</p>
          <h2 className="mt-1 text-lg font-bold text-[#1F2924]">Review Ingredients</h2>
          <p className="mt-1 text-sm text-[#5C6460]">
            Add, rename, or remove items—or start directly from a manual pantry list.
          </p>
        </Link>

        <Link
          href="/recipes"
          className="rounded-2xl border border-[#E5DCCD] bg-white p-5 shadow-sm transition hover:border-[#2D6A4F]"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2D6A4F]">Step 3</p>
          <div className="mt-1 flex items-center gap-2">
            <UtensilsCrossed className="h-4 w-4 text-[#2D6A4F]" />
            <h2 className="text-lg font-bold text-[#1F2924]">Browse 38+ Recipes</h2>
          </div>
          <p className="mt-1 text-sm text-[#5C6460]">
            Includes Indian vegetarian curries, quick breakfasts, and 15-minute meals.
          </p>
        </Link>

        <Link
          href="/planner"
          className="rounded-2xl border border-[#E5DCCD] bg-white p-5 shadow-sm transition hover:border-[#2D6A4F]"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2D6A4F]">Step 4</p>
          <div className="mt-1 flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[#2D6A4F]" />
            <h2 className="text-lg font-bold text-[#1F2924]">Weekly Meal Planner</h2>
          </div>
          <p className="mt-1 text-sm text-[#5C6460]">
            Assign saved recipes to breakfast, lunch, or dinner and generate a shopping list.
          </p>
        </Link>
      </section>
    </div>
  );
}
