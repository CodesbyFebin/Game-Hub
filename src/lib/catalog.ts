// Shared demo catalog. Pure data + pure filters: safe to import from client and server.
// Every title is a labelled sample entry; nothing here is a verified store listing.

import { addDaysToKey, formatIstClock, istDateAt, istDateKey } from "./time";

export type Game = {
  id: number;
  title: string;
  category: string;
  source: string;
  tagline: string;
  palette: string;
  mark: string;
  free: boolean;
  /** Minimum system RAM in GB the demo compatibility estimate assumes. */
  minRamGb: number;
  /** Approximate install size in GB. */
  sizeGb: number;
};

export const GAMES: readonly Game[] = [
  { id: 1, title: "Elden Ring", category: "Action RPG", source: "Steam", tagline: "Explore an unforgettable fantasy world", palette: "1", mark: "ER", free: false, minRamGb: 16, sizeGb: 60 },
  { id: 2, title: "Minecraft", category: "Sandbox", source: "Minecraft", tagline: "Build, mine and imagine", palette: "2", mark: "MC", free: false, minRamGb: 4, sizeGb: 1 },
  { id: 3, title: "Cyberpunk 2077", category: "RPG", source: "Steam", tagline: "Your story in a neon future", palette: "3", mark: "CP", free: false, minRamGb: 16, sizeGb: 70 },
  { id: 4, title: "Apex Legends", category: "Shooter", source: "EA", tagline: "Legends rise together", palette: "4", mark: "AP", free: true, minRamGb: 8, sizeGb: 50 },
  { id: 5, title: "Roblox", category: "Sandbox", source: "Roblox", tagline: "Create and explore experiences", palette: "5", mark: "RB", free: true, minRamGb: 4, sizeGb: 1 },
  { id: 6, title: "Rocket League", category: "Sports", source: "Epic", tagline: "Football meets rocket-powered cars", palette: "6", mark: "RL", free: true, minRamGb: 8, sizeGb: 20 },
  { id: 7, title: "Hades II", category: "Action RPG", source: "Steam", tagline: "Challenge the underworld", palette: "7", mark: "H2", free: false, minRamGb: 8, sizeGb: 10 },
  { id: 8, title: "Brawlhalla", category: "Fighting", source: "Steam", tagline: "Battle your friends", palette: "8", mark: "BH", free: true, minRamGb: 4, sizeGb: 2 }
];

export const CATEGORIES: readonly string[] = ["All", ...Array.from(new Set(GAMES.map((g) => g.category)))];

export const LOW_RAM_BUDGETS = [4, 8, 16] as const;

export function getGame(id: number): Game | undefined {
  return GAMES.find((g) => g.id === id);
}

export type GameFilters = {
  query?: string;
  category?: string;
  freeOnly?: boolean;
  maxRamGb?: number;
};

export function filterGames(games: readonly Game[], filters: GameFilters): Game[] {
  const query = (filters.query ?? "").trim().toLowerCase();
  const category = filters.category ?? "All";
  return games.filter((g) => {
    if (category !== "All" && g.category !== category) return false;
    if (filters.freeOnly && !g.free) return false;
    if (typeof filters.maxRamGb === "number" && g.minRamGb > filters.maxRamGb) return false;
    if (query && ![g.title, g.source, g.category].join(" ").toLowerCase().includes(query)) return false;
    return true;
  });
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export type EventDef = {
  id: string;
  title: string;
  kind: string;
  /** 0 = today (IST), 1 = tomorrow (IST). */
  dayOffset: number;
  hourIST: number;
  minuteIST: number;
  reward: string;
  palette: string;
};

export const EVENT_DEFS: readonly EventDef[] = [
  { id: "arena-daily-cup", title: "Arena Daily Cup", kind: "Competition", dayOffset: 0, hourIST: 19, minuteIST: 0, reward: "Demo GH 500", palette: "1" },
  { id: "minecraft-build-battle", title: "Minecraft Build Battle", kind: "Build", dayOffset: 0, hourIST: 20, minuteIST: 0, reward: "Demo GH 200", palette: "2" },
  { id: "gta-community-night", title: "GTA Community Night", kind: "Competition", dayOffset: 0, hourIST: 21, minuteIST: 0, reward: "Demo event", palette: "3" },
  { id: "speedrun-showdown", title: "Speedrun Showdown", kind: "Competition", dayOffset: 1, hourIST: 19, minuteIST: 0, reward: "Demo badge", palette: "4" },
  { id: "stream-and-learn", title: "Stream & Learn", kind: "Streaming", dayOffset: 1, hourIST: 20, minuteIST: 0, reward: "Demo challenge", palette: "5" }
];

export const EVENT_DURATION_MINUTES = 120;

export type GameEvent = EventDef & { startsAt: Date; endsAt: Date };

/** Resolve the rolling schedule against `now`, in IST. */
export function getEvents(now: Date): GameEvent[] {
  const todayKey = istDateKey(now);
  return EVENT_DEFS.map((def) => {
    const startsAt = istDateAt(addDaysToKey(todayKey, def.dayOffset), def.hourIST, def.minuteIST);
    return { ...def, startsAt, endsAt: new Date(startsAt.getTime() + EVENT_DURATION_MINUTES * 60_000) };
  });
}

export function isEventToday(event: GameEvent, now: Date): boolean {
  return istDateKey(event.startsAt) === istDateKey(now);
}

export function isEventUpcoming(event: GameEvent, now: Date): boolean {
  return event.startsAt.getTime() > now.getTime();
}

/** "Today · 19:00", "Tomorrow · 19:00" or "28 Dec · 19:00", always in IST. */
export function formatEventWhen(event: GameEvent, now: Date): string {
  const clock = formatIstClock(event.startsAt);
  const today = istDateKey(now);
  const day = istDateKey(event.startsAt);
  if (day === today) return `Today · ${clock}`;
  if (day === addDaysToKey(today, 1)) return `Tomorrow · ${clock}`;
  const [, m, d] = day.split("-").map(Number);
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1];
  return `${d} ${month} · ${clock}`;
}
