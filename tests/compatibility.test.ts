import { describe, expect, it } from "vitest";
import { GAMES, type Game } from "../src/lib/catalog";
import {
  DEFAULT_PROFILE,
  assessGame,
  countByLevel,
  parseHardwareProfile,
  type HardwareProfile
} from "../src/lib/compatibility";

const game = (partial: Partial<Game>): Game => ({ ...GAMES[0], ...partial });

describe("assessGame", () => {
  it("reports below minimum when RAM is short", () => {
    const r = assessGame(game({ minRamGb: 16, sizeGb: 10 }), { ramGb: 8, freeStorageGb: 100, gpuTier: "high" });
    expect(r.level).toBe("below_minimum");
    expect(r.settings).toBeNull();
  });

  it("reports storage short before considering GPU", () => {
    const r = assessGame(game({ minRamGb: 4, sizeGb: 70 }), { ramGb: 32, freeStorageGb: 10, gpuTier: "high" });
    expect(r.level).toBe("storage_short");
    expect(r.note).toContain("70 GB");
  });

  it("gives excellent only with 2x RAM headroom and a high-end GPU", () => {
    expect(assessGame(game({ minRamGb: 8, sizeGb: 10 }), { ramGb: 16, freeStorageGb: 50, gpuTier: "high" }).level).toBe("excellent");
    expect(assessGame(game({ minRamGb: 8, sizeGb: 10 }), { ramGb: 16, freeStorageGb: 50, gpuTier: "mid" }).level).toBe("good");
  });

  it("caps an integrated GPU on a heavier title at minimum settings", () => {
    const r = assessGame(game({ minRamGb: 8, sizeGb: 10 }), { ramGb: 16, freeStorageGb: 50, gpuTier: "integrated" });
    expect(r.level).toBe("minimum");
    expect(r.settings).toBe("Low");
  });

  it("meets the boundary exactly: RAM == min and storage == size", () => {
    const r = assessGame(game({ minRamGb: 8, sizeGb: 50 }), { ramGb: 8, freeStorageGb: 50, gpuTier: "mid" });
    expect(r.level).toBe("good");
    expect(r.settings).toBe("Medium");
  });
});

describe("parseHardwareProfile", () => {
  it("accepts a valid profile and rejects junk", () => {
    expect(parseHardwareProfile({ ramGb: 16, freeStorageGb: 100, gpuTier: "high" })).toEqual({ ramGb: 16, freeStorageGb: 100, gpuTier: "high" });
    expect(parseHardwareProfile(null)).toBeNull();
    expect(parseHardwareProfile({ ramGb: 0, freeStorageGb: 10, gpuTier: "mid" })).toBeNull();
    expect(parseHardwareProfile({ ramGb: 8, freeStorageGb: -1, gpuTier: "mid" })).toBeNull();
    expect(parseHardwareProfile({ ramGb: 8, freeStorageGb: 10, gpuTier: "ultra" })).toBeNull();
  });
});

describe("countByLevel", () => {
  it("counts every assessment for a profile", () => {
    const profile: HardwareProfile = DEFAULT_PROFILE;
    const results = GAMES.map((g) => assessGame(g, profile));
    const counts = countByLevel(results);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    expect(total).toBe(GAMES.length);
  });
});
