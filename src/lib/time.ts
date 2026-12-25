// Timezone helpers. GameHub schedules everything in India Standard Time (UTC+05:30)
// so "Today" means today in IST for every viewer, not in the server's locale.

export const IST_OFFSET_MS = 330 * 60 * 1000;

/** Calendar day (YYYY-MM-DD) of an instant, as seen in IST. */
export function istDateKey(date: Date): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Shift a YYYY-MM-DD calendar key by whole days. */
export function addDaysToKey(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The instant for a wall-clock time in IST on a given IST calendar day. */
export function istDateAt(dayKey: string, hourIST: number, minuteIST: number): Date {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hourIST, minuteIST) - IST_OFFSET_MS);
}

/** "19:00" — wall-clock time in IST, 24-hour. */
export function formatIstClock(date: Date): string {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`;
}
