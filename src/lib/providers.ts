// Provider adapter registry (RC2). External account imports need registered OAuth
// apps and provider approval, so every external adapter reports configured: false.
// The only live import source is the built-in demo catalog.

export type ProviderDefinition = {
  id: string;
  name: string;
  /** True only when an authorized adapter is wired and credentials exist. */
  configured: boolean;
  note: string;
};

export const PROVIDERS: ProviderDefinition[] = [
  "Steam", "Epic Games", "GOG", "Xbox", "PlayStation", "EA", "Ubisoft", "Riot",
  "Battle.net", "Roblox", "Minecraft", "Twitch", "YouTube", "Discord"
].map((name) => ({
  id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  name,
  configured: false,
  note: "OAuth app and provider approval required"
}));

export const IMPORT_SOURCES = ["catalog"] as const;
export type ImportSource = (typeof IMPORT_SOURCES)[number];

export function isImportSource(value: string): value is ImportSource {
  return (IMPORT_SOURCES as readonly string[]).includes(value);
}
