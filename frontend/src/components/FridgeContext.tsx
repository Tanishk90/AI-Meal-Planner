"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { DetectedIngredient } from "@/lib/types";

interface FridgeStorageState {
  photoPreviewUrl: string | null;
  ingredients: DetectedIngredient[];
  confirmedIngredients: string[];
  isDemoMode: boolean;
  demoNotice: string | null;
  scanProvider: string | null;
}

const DEFAULT_STATE: FridgeStorageState = {
  photoPreviewUrl: null,
  ingredients: [],
  confirmedIngredients: [],
  isDemoMode: false,
  demoNotice: null,
  scanProvider: null,
};

interface FridgeContextValue extends FridgeStorageState {
  setPhotoPreviewUrl: (url: string | null) => void;
  setIngredients: React.Dispatch<React.SetStateAction<DetectedIngredient[]>>;
  setConfirmedIngredients: (items: string[]) => void;
  setIsDemoMode: (val: boolean) => void;
  setDemoNotice: (msg: string | null) => void;
  setScanProvider: (provider: string | null) => void;
  resetScan: () => void;
}

const FridgeContext = createContext<FridgeContextValue | undefined>(undefined);
const STORAGE_KEY = "fridge_to_feast_state_v1";

export function FridgeProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FridgeStorageState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<FridgeStorageState>;
          setState({
            photoPreviewUrl:
              typeof parsed.photoPreviewUrl === "string" ? parsed.photoPreviewUrl : null,
            ingredients: Array.isArray(parsed.ingredients) ? parsed.ingredients : [],
            confirmedIngredients: Array.isArray(parsed.confirmedIngredients)
              ? parsed.confirmedIngredients
              : [],
            isDemoMode: Boolean(parsed.isDemoMode),
            demoNotice: typeof parsed.demoNotice === "string" ? parsed.demoNotice : null,
            scanProvider: typeof parsed.scanProvider === "string" ? parsed.scanProvider : null,
          });
        }
      } catch {
        // Ignore storage read issues
      } finally {
        setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const safePreview =
        state.photoPreviewUrl && state.photoPreviewUrl.length < 1_500_000
          ? state.photoPreviewUrl
          : null;
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          ...state,
          photoPreviewUrl: safePreview,
        })
      );
    } catch {
      // Ignore quota errors cleanly
    }
  }, [hydrated, state]);

  const setPhotoPreviewUrl = useCallback((photoPreviewUrl: string | null) => {
    setState((prev) => ({ ...prev, photoPreviewUrl }));
  }, []);

  const setIngredients: React.Dispatch<React.SetStateAction<DetectedIngredient[]>> = useCallback(
    (action) => {
      setState((prev) => ({
        ...prev,
        ingredients: typeof action === "function" ? action(prev.ingredients) : action,
      }));
    },
    []
  );

  const setConfirmedIngredients = useCallback((confirmedIngredients: string[]) => {
    setState((prev) => ({ ...prev, confirmedIngredients }));
  }, []);

  const setIsDemoMode = useCallback((isDemoMode: boolean) => {
    setState((prev) => ({ ...prev, isDemoMode }));
  }, []);

  const setDemoNotice = useCallback((demoNotice: string | null) => {
    setState((prev) => ({ ...prev, demoNotice }));
  }, []);

  const setScanProvider = useCallback((scanProvider: string | null) => {
    setState((prev) => ({ ...prev, scanProvider }));
  }, []);

  const resetScan = useCallback(() => {
    setState(DEFAULT_STATE);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  return (
    <FridgeContext.Provider
      value={{
        ...state,
        setPhotoPreviewUrl,
        setIngredients,
        setConfirmedIngredients,
        setIsDemoMode,
        setDemoNotice,
        setScanProvider,
        resetScan,
      }}
    >
      {children}
    </FridgeContext.Provider>
  );
}

export function useFridge() {
  const ctx = useContext(FridgeContext);
  if (!ctx) {
    throw new Error("useFridge must be used inside FridgeProvider");
  }
  return ctx;
}
