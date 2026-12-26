"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getFridgeInventory } from "@/lib/api";
import type {
  DetectedIngredient,
  FridgeIngredient,
  FridgeInventoryResponse,
} from "@/lib/types";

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
  inventoryItems: FridgeIngredient[];
  expiringSoonCount: number;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  plannerVersion: number;
  bumpPlannerVersion: () => void;
  syncInventoryResponse: (res: FridgeInventoryResponse) => void;
  refreshInventory: () => Promise<void>;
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

function mapSavedToDetected(item: FridgeIngredient): DetectedIngredient {
  return {
    id: `db-${item.id}`,
    name: item.name,
    normalized_name: item.normalized_name,
    confidence: item.confidence,
    confidence_score: item.confidence_score ?? null,
    uncertain: item.uncertain,
    note: item.note ?? null,
    expires_on: item.expires_on ?? null,
  };
}

export function FridgeProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FridgeStorageState>(DEFAULT_STATE);
  const [inventoryItems, setInventoryItems] = useState<FridgeIngredient[]>([]);
  const [expiringSoonCount, setExpiringSoonCount] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [plannerVersion, setPlannerVersion] = useState(0);

  const syncInventoryResponse = useCallback((res: FridgeInventoryResponse) => {
    setInventoryItems(res.items);
    setExpiringSoonCount(res.expiring_soon_count);
    const mapped = res.items.map(mapSavedToDetected);
    setState((prev) => ({
      ...prev,
      ingredients: mapped,
      confirmedIngredients: mapped.map((i) => i.name),
    }));
  }, []);

  const refreshInventory = useCallback(async () => {
    try {
      const res = await getFridgeInventory();
      setInventoryItems(res.items);
      setExpiringSoonCount(res.expiring_soon_count);
      setState((prev) => {
        if (prev.ingredients.length > 0 || res.items.length === 0) {
          return prev;
        }
        const mapped = res.items.map(mapSavedToDetected);
        return {
          ...prev,
          ingredients: mapped,
          confirmedIngredients: mapped.map((i) => i.name),
        };
      });
    } catch {
      // Handled by per-page error states if backend is unreachable
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      let hasSessionItems = false;
      try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<FridgeStorageState>;
          const storedIngredients = Array.isArray(parsed.ingredients) ? parsed.ingredients : [];
          hasSessionItems = storedIngredients.length > 0;
          setState({
            photoPreviewUrl:
              typeof parsed.photoPreviewUrl === "string" ? parsed.photoPreviewUrl : null,
            ingredients: storedIngredients,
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

      getFridgeInventory()
        .then((res) => {
          if (!active) return;
          setInventoryItems(res.items);
          setExpiringSoonCount(res.expiring_soon_count);
          if (!hasSessionItems && res.items.length > 0) {
            const mapped = res.items.map(mapSavedToDetected);
            setState((prev) => ({
              ...prev,
              ingredients: mapped,
              confirmedIngredients: mapped.map((i) => i.name),
            }));
          }
        })
        .catch(() => {
          // Ignore quietly on initial mount; pages surface backend errors clearly
        });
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

  const bumpPlannerVersion = useCallback(() => {
    setPlannerVersion((v) => v + 1);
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
        inventoryItems,
        expiringSoonCount,
        searchQuery,
        setSearchQuery,
        plannerVersion,
        bumpPlannerVersion,
        syncInventoryResponse,
        refreshInventory,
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
