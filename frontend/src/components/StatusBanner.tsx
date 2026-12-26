"use client";

import { AlertTriangle, Info, Loader2, WifiOff } from "lucide-react";

export function ErrorBanner({
  title = "Something went wrong",
  message,
  isNetworkError = false,
  onRetry,
}: {
  title?: string;
  message: string;
  isNetworkError?: boolean;
  onRetry?: () => void;
}) {
  const Icon = isNetworkError ? WifiOff : AlertTriangle;
  return (
    <div
      role="alert"
      className="rounded-2xl border border-red-200 bg-red-50/90 p-4 text-red-950 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div className="flex-1 text-sm">
          <p className="font-semibold">{title}</p>
          <p className="mt-1 text-red-800">{message}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
            >
              Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function DemoModeBanner({ notice }: { notice?: string | null }) {
  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-sm">
      <div className="flex items-start gap-3">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div className="text-sm">
          <p className="font-semibold">Demo Mode Active (No AI API Key Configured)</p>
          <p className="mt-1 text-amber-900">
            {notice ||
              "Sample fridge ingredients are shown so you can test the full workflow. Add GEMINI_API_KEY or OPENAI_API_KEY to backend/.env for real photo detection."}
          </p>
        </div>
      </div>
    </div>
  );
}

export function LoadingState({ message = "Loading..." }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E5DCCD] bg-white px-6 py-14 text-center shadow-sm">
      <Loader2 className="h-8 w-8 animate-spin text-[#2D6A4F]" />
      <p className="mt-3 text-sm font-medium text-[#37423C]">{message}</p>
    </div>
  );
}
