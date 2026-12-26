// Server-only configuration. Read lazily so a missing optional value never breaks
// the build; every limit has a safe default.

function int(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export const AI_LIMITS = {
  get timeoutMs() { return int("AI_TIMEOUT_MS", 20_000, 1_000, 60_000); },
  get maxOutputTokens() { return int("AI_MAX_OUTPUT_TOKENS", 512, 32, 4_096); },
  get maxBodyBytes() { return int("AI_MAX_BODY_BYTES", 16_384, 1_024, 65_536); },
  get dailyTokensPerUser() { return int("AI_DAILY_TOKENS_PER_USER", 30_000, 100, 10_000_000); },
  get dailyRequestsPerUser() { return int("AI_DAILY_REQUESTS_PER_USER", 40, 1, 100_000); },
  get dailyTokensGlobal() { return int("AI_DAILY_TOKENS_GLOBAL", 500_000, 100, 1_000_000_000); },
  get maxMessages() { return 12; },
  get maxMessageChars() { return 2_000; },
  get maxAudioBytes() { return int("AI_MAX_AUDIO_BYTES", 1_500_000, 10_000, 4_000_000); },
  get transcribeTimeoutMs() { return int("AI_TRANSCRIBE_TIMEOUT_MS", 30_000, 1_000, 60_000); }
};

export const RATE_LIMITS = {
  aiPerUser: { limit: int("AI_RATE_LIMIT_MAX", 12, 1, 1_000), windowMs: 5 * 60_000 },
  loginPerIp: { limit: int("LOGIN_RATE_LIMIT_MAX", 10, 1, 1_000), windowMs: 15 * 60_000 },
  registerPerIp: { limit: int("REGISTER_RATE_LIMIT_MAX", 5, 1, 1_000), windowMs: 60 * 60_000 },
  writesPerUser: { limit: int("WRITE_RATE_LIMIT_MAX", 120, 1, 10_000), windowMs: 60_000 },
  messagesPerUser: { limit: int("MESSAGE_RATE_LIMIT_MAX", 10, 1, 1_000), windowMs: 10_000 },
  transcribePerUser: { limit: int("TRANSCRIBE_RATE_LIMIT_MAX", 8, 1, 1_000), windowMs: 5 * 60_000 },
  matchmakingPerUser: { limit: int("MATCHMAKING_RATE_LIMIT_MAX", 20, 1, 1_000), windowMs: 60_000 }
};

/** Only the two chat models the SDK declares are accepted; anything else falls back. */
export type SarvamModel = "sarvam-105b" | "sarvam-105b-conversations";

export function getSarvamConfig(): { apiKey: string; model: SarvamModel } {
  const raw = process.env.SARVAM_MODEL;
  const model: SarvamModel = raw === "sarvam-105b" ? "sarvam-105b" : "sarvam-105b-conversations";
  return { apiKey: process.env.SARVAM_API_KEY ?? "", model };
}
