import { describe, expect, it } from "vitest";
import {
  EVENT_DEFS,
  GAMES,
  filterGames,
  formatEventWhen,
  getEvents,
  isEventToday,
  isEventUpcoming
} from "../src/lib/catalog";

describe("catalog filters", () => {
  it("has 8 sample games and marks free ones explicitly", () => {
    expect(GAMES).toHaveLength(8);
    expect(GAMES.filter((g) => g.free).map((g) => g.title).sort()).toEqual(["Apex Legends", "Brawlhalla", "Roblox", "Rocket League"]);
  });

  it("freeOnly excludes paid titles", () => {
    const free = filterGames(GAMES, { freeOnly: true });
    expect(free.length).toBe(4);
    expect(free.every((g) => g.free)).toBe(true);
    expect(free.map((g) => g.title)).not.toContain("Elden Ring");
  });

  it("maxRamGb filters by minimum RAM requirement", () => {
    const low = filterGames(GAMES, { maxRamGb: 4 });
    expect(low.map((g) => g.title).sort()).toEqual(["Brawlhalla", "Minecraft", "Roblox"]);
    expect(filterGames(GAMES, { maxRamGb: 8 }).length).toBe(6);
    expect(filterGames(GAMES, { maxRamGb: 16 }).length).toBe(8);
  });

  it("query and category combine", () => {
    expect(filterGames(GAMES, { query: "mine" }).map((g) => g.title)).toEqual(["Minecraft"]);
    expect(filterGames(GAMES, { category: "Action RPG" }).map((g) => g.title)).toEqual(["Elden Ring", "Hades II"]);
    expect(filterGames(GAMES, { category: "Action RPG", freeOnly: true })).toHaveLength(0);
  });
});

describe("IST event scheduling", () => {
  // 2026-12-26 20:00 UTC = 2026-12-27 01:30 IST → "today" is 27 Dec in IST.
  const lateUtc = new Date("2026-12-26T20:00:00Z");
  // 2026-12-26 18:29 UTC = 2026-12-26 23:59 IST → "today" is still 26 Dec in IST.
  const justBeforeIstMidnight = new Date("2026-12-26T18:29:00Z");
  // 2026-12-26 18:30 UTC = 2026-12-27 00:00 IST → IST has rolled over.
  const istMidnight = new Date("2026-12-26T18:30:00Z");

  it("resolves dayOffset 0 to today in IST, not the UTC day", () => {
    const events = getEvents(lateUtc);
    const cup = events.find((e) => e.id === "arena-daily-cup")!;
    expect(cup.startsAt.toISOString()).toBe("2026-12-27T13:30:00.000Z"); // 19:00 IST on 27 Dec
    expect(isEventToday(cup, lateUtc)).toBe(true);
  });

  it("keeps yesterday's events out of Today once IST rolls over", () => {
    const events = getEvents(istMidnight);
    const cup = events.find((e) => e.id === "arena-daily-cup")!;
    expect(cup.startsAt.toISOString()).toBe("2026-12-27T13:30:00.000Z");
    expect(isEventUpcoming(cup, istMidnight)).toBe(true);
    expect(isEventToday(cup, justBeforeIstMidnight)).toBe(false);
  });

  it("an event that already started today is still Today, but not Upcoming", () => {
    const events = getEvents(justBeforeIstMidnight);
    const cup = events.find((e) => e.id === "arena-daily-cup")!;
    expect(cup.startsAt.toISOString()).toBe("2026-12-26T13:30:00.000Z");
    expect(isEventToday(cup, justBeforeIstMidnight)).toBe(true);
    expect(isEventUpcoming(cup, justBeforeIstMidnight)).toBe(false);
  });

  it("tomorrow's events are never in Today", () => {
    const events = getEvents(lateUtc);
    const tomorrow = events.filter((e) => e.dayOffset === 1);
    expect(tomorrow).toHaveLength(2);
    expect(tomorrow.every((e) => !isEventToday(e, lateUtc))).toBe(true);
    expect(tomorrow.every((e) => isEventUpcoming(e, lateUtc))).toBe(true);
  });

  it("formats event times in IST", () => {
    const events = getEvents(lateUtc);
    const today = events.find((e) => e.id === "arena-daily-cup")!;
    const tomorrow = events.find((e) => e.id === "speedrun-showdown")!;
    expect(formatEventWhen(today, lateUtc)).toBe("Today · 19:00");
    expect(formatEventWhen(tomorrow, lateUtc)).toBe("Tomorrow · 19:00");
  });

  it("event ids are unique and stable", () => {
    expect(new Set(EVENT_DEFS.map((e) => e.id)).size).toBe(EVENT_DEFS.length);
  });
});
