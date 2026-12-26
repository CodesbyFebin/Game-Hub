// Server-side chat moderation (RC4). A small starter blocklist plus text hygiene.
// This is not a substitute for a real moderation service; it stops the obvious cases.

export const MAX_MESSAGE_LENGTH = 500;

const BLOCKED_TERMS = ["idiot", "moron", "loser", "shut up", "kys", "kill yourself", "stupid"];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const BLOCKED_PATTERNS = BLOCKED_TERMS.map((term) => new RegExp(`\\b${escapeRegExp(term)}\\b`, "i"));

export type ScreenResult = { ok: true; text: string } | { ok: false; reason: string };

/** Clean whitespace/control characters, enforce length, and reject blocked language. */
export function screenMessage(raw: string): ScreenResult {
  const text = raw
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (text.length === 0) return { ok: false, reason: "Message cannot be empty." };
  if (text.length > MAX_MESSAGE_LENGTH) return { ok: false, reason: `Message must be at most ${MAX_MESSAGE_LENGTH} characters.` };
  if (BLOCKED_PATTERNS.some((re) => re.test(text))) {
    return { ok: false, reason: "That message contains language blocked by the community filter." };
  }
  return { ok: true, text };
}
