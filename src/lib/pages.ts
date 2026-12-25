import {
  House,
  Library,
  Gift,
  Users,
  Server,
  Trophy,
  CalendarDays,
  Gamepad2,
  Target,
  Radio,
  ShoppingCart,
  Plug,
  Bot,
  Zap
} from "lucide-react";

export type Screen =
  | "home"
  | "library"
  | "discover"
  | "social"
  | "servers"
  | "arena"
  | "events"
  | "gta-live"
  | "challenges"
  | "live"
  | "marketplace"
  | "integrations"
  | "ai"
  | "library-all"
  | "lowram";

export type PageDef = { id: Screen; label: string; path: string; icon: typeof House };

export const PAGES: PageDef[] = [
  { id: "home", label: "Home", path: "/home", icon: House },
  { id: "library", label: "Library", path: "/library", icon: Library },
  { id: "discover", label: "Free Games", path: "/discover", icon: Gift },
  { id: "social", label: "GameHub Connect", path: "/social", icon: Users },
  { id: "servers", label: "Servers", path: "/servers", icon: Server },
  { id: "arena", label: "Arena", path: "/arena", icon: Trophy },
  { id: "events", label: "Daily Events", path: "/events", icon: CalendarDays },
  { id: "gta-live", label: "GTA Live", path: "/events/gta-live", icon: Gamepad2 },
  { id: "challenges", label: "Challenges", path: "/challenges", icon: Target },
  { id: "live", label: "Live & Streaming", path: "/live", icon: Radio },
  { id: "marketplace", label: "Marketplace", path: "/marketplace", icon: ShoppingCart },
  { id: "integrations", label: "Integrations", path: "/integrations", icon: Plug },
  { id: "ai", label: "GameHub AI", path: "/ai", icon: Bot },
  { id: "library-all", label: "All Games", path: "/library/all", icon: Library },
  { id: "lowram", label: "LowRAM Mode", path: "/library/lowram", icon: Zap }
];

/** Returns the screen for a pathname, or null for an unknown route (renders 404). */
export function screenFromPath(path: string): Screen | null {
  if (path === "/" || path === "") return "home";
  return PAGES.find((p) => p.path === path)?.id ?? null;
}

export function isKnownPath(path: string): boolean {
  return path === "/" || PAGES.some((p) => p.path === path);
}
