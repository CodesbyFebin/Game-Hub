// Hardware compatibility estimates for the demo catalog (RC2).
// Pure functions: the same rules run in the UI and in tests.

import type { Game } from "./catalog";

export type GpuTier = "integrated" | "mid" | "high";
export type HardwareProfile = { ramGb: number; freeStorageGb: number; gpuTier: GpuTier };

export type CompatLevel = "excellent" | "good" | "minimum" | "below_minimum" | "storage_short";
export type CompatResult = {
  level: CompatLevel;
  label: string;
  settings: "Low" | "Medium" | "High" | null;
  note: string;
};

export const GPU_TIERS: readonly GpuTier[] = ["integrated", "mid", "high"];
export const GPU_LABELS: Record<GpuTier, string> = {
  integrated: "Integrated graphics",
  mid: "Mid-range GPU",
  high: "High-end GPU"
};
export const RAM_OPTIONS = [4, 8, 16, 32] as const;
export const STORAGE_OPTIONS = [10, 50, 100, 250] as const;
export const DEFAULT_PROFILE: HardwareProfile = { ramGb: 8, freeStorageGb: 50, gpuTier: "mid" };

export function assessGame(game: Game, hw: HardwareProfile): CompatResult {
  if (hw.ramGb < game.minRamGb) {
    return { level: "below_minimum", label: "Below minimum", settings: null, note: `Needs ${game.minRamGb} GB RAM; you have ${hw.ramGb} GB.` };
  }
  if (hw.freeStorageGb < game.sizeGb) {
    return { level: "storage_short", label: "Not enough storage", settings: null, note: `Needs about ${game.sizeGb} GB free; you have ${hw.freeStorageGb} GB.` };
  }
  if (hw.ramGb >= game.minRamGb * 2 && hw.gpuTier === "high") {
    return { level: "excellent", label: "Runs great", settings: "High", note: "Comfortable headroom over the demo minimum — high settings." };
  }
  if (hw.gpuTier === "integrated" && game.minRamGb >= 8) {
    return { level: "minimum", label: "Minimum only", settings: "Low", note: "Integrated graphics on a heavier title — expect low settings." };
  }
  return {
    level: "good",
    label: "Runs well",
    settings: hw.gpuTier === "high" ? "High" : "Medium",
    note: "Meets the demo minimum with some headroom."
  };
}

/** Validate a hardware profile coming from localStorage or a request body. */
export function parseHardwareProfile(raw: unknown): HardwareProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  const ramGb = Number(v.ramGb);
  const freeStorageGb = Number(v.freeStorageGb);
  const gpuTier = String(v.gpuTier);
  if (!Number.isFinite(ramGb) || ramGb < 1 || ramGb > 512) return null;
  if (!Number.isFinite(freeStorageGb) || freeStorageGb < 0 || freeStorageGb > 10_000) return null;
  if (!GPU_TIERS.includes(gpuTier as GpuTier)) return null;
  return { ramGb, freeStorageGb, gpuTier: gpuTier as GpuTier };
}

export function countByLevel(results: CompatResult[]): Record<CompatLevel, number> {
  const out: Record<CompatLevel, number> = { excellent: 0, good: 0, minimum: 0, below_minimum: 0, storage_short: 0 };
  for (const r of results) out[r.level] += 1;
  return out;
}
