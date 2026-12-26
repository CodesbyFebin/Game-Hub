# GameHub Ultimate MAX — RC2 to RC6

**Version:** 0.3.0-max · **Date:** 2026-12-26 · **Builds on:** RC1 (`d470bdd`)

This release continues the roadmap from RC1 through RC6. Everything below runs in the
repository and is covered by tests or a smoke test, **except** the parts that need
external accounts this repository does not have (Sarvam API key, OAuth provider apps,
payment gateway, LiveKit). Those are listed under "Blocked on credentials" and stay
explicitly marked as not configured in the UI.

## RC2 — Universal gaming library

| Feature | State |
| --- | --- |
| Personal library (add/remove catalog titles, persisted per user) | Live — `/api/library`, `LibraryItem` |
| Hardware compatibility engine (RAM, free storage, GPU tier → verdict + recommended settings) | Live — `src/lib/compatibility.ts`, shown in LowRAM mode and the game dialog |
| Hardware profile remembered on the device | Live — `localStorage`, validated by `parseHardwareProfile` |
| Free-to-play discovery, IST-aware events, 404 | From RC1 |
| Offline browsing | Live — PWA service worker caches the app shell and static assets (see RC6) |
| Authorized provider imports (Steam, Epic, …) | **Blocked** — adapter registry in `src/lib/providers.ts`, every provider `configured: false` until OAuth apps exist. Only the built-in catalog can be imported. |

## RC3 — AI intelligence

| Feature | State |
| --- | --- |
| Sarvam chat with auth, rate limits, token budget | From RC1 |
| Grounded answers: system prompt includes the 8-title catalog + the player's RAM/GPU profile | Live — `buildSystemPrompt` in the chat route |
| Reply language selector (English, Malayalam, Hindi, Tamil, Telugu, Kannada, Bengali, Marathi, Gujarati) | Live — `language` field validated server-side |
| Voice input: record a clip in the browser, transcribe with Sarvam `saaras:v4` | Code complete — `/api/ai/transcribe` (auth, rate limit, 1.5 MB cap, 30 s timeout, audio not stored). Needs `SARVAM_API_KEY` to respond; returns 503 without it |
| Privacy controls: export all account data, delete account and cascaded data | Live — `GET`/`DELETE /api/account`, buttons on the AI screen |
| Usage quotas | From RC1 |

## RC4 — Multiplayer ecosystem

| Feature | State |
| --- | --- |
| Real-time chat | Live — Server-Sent Events at `/api/messages/stream` (polls the DB, works across instances; browser reconnects) |
| Chat moderation | Live — `src/lib/moderation.ts` blocks listed terms, strips control chars, enforces 500 chars |
| Matchmaking | Live — queue + server-side pairing (`/api/matchmaking`, `MatchQueueEntry`, `Match`); Arena screen has Quick match |
| Voice rooms | **Blocked** — needs a WebRTC/SFU provider (e.g. LiveKit) and its tokens; UI stays disabled |
| Tournament administration | **Not built** — RSVPs are persisted; brackets/anti-cheat remain open |

## RC5 — Commerce and trust

| Feature | State |
| --- | --- |
| Server-authoritative points ledger | Live — `PointsEntry`, idempotent `awardAchievement`; awards for event RSVP (50), first message (10), first AI reply (20), first match (30) |
| Signed achievement receipts | Live — HMAC-SHA256 over `receiptId|userId|achievement|points|issuedAt`; verifier in `src/lib/receipts.ts`; secret from `RECEIPT_SECRET` |
| Rewards UI | Live — right rail shows the real balance and latest ledger entries |
| Marketplace checkout, verified offers, payment | **Blocked** — needs a payment provider and verified listings; checkout stays disabled |
| Provider authorization (OAuth) | **Blocked** — see RC2 |
| Fraud protection | Rate limits, idempotency keys, Origin checks, audit log from RC1 |

## RC6 — Production MAX

| Feature | State |
| --- | --- |
| PWA | Live — `public/manifest.webmanifest`, icons (SVG + 192/512 PNG), `public/sw.js` (network-first pages, cache-first static, never caches `/api`), registered in the root layout |
| Accessibility | Skip link, focus-trapped dialog, `aria-pressed` on toggles, `aria-live` on AI chat and matchmaking, labelled inputs |
| Security headers | From RC1 |
| CI | lint, typecheck, 69 tests, build on every push |
| Cross-browser / E2E, Lighthouse budget, deployment | **Not done here** — no browser matrix or hosting in this environment |
| Release provenance | Footer shows version + build date; this note records the base commit |

## Verification for this release

- `npm run lint` clean, `npm run typecheck` clean, `npm test` 69 passed (10 files)
- `npm run build` succeeds with the new routes (`/api/library`, `/api/rewards`, `/api/matchmaking`, `/api/account`, `/api/messages/stream`, `/api/ai/transcribe`)
- Live server smoke test: library toggle, rewards ledger after RSVP, matchmaking pairing of two accounts, SSE delivery of a new message, account export, account delete, moderation rejection, 503 on transcribe without a Sarvam key
- Headless Chromium screenshots: LowRAM hardware controls, AI language row + voice button, Arena quick match, rewards rail (signed in)

## Still blocked on credentials

1. `SARVAM_API_KEY` — chat and voice transcription call the real API only when set.
2. Provider OAuth apps (Steam, Epic, …) — no adapters can be authorized without them.
3. Payment provider — checkout cannot be enabled.
4. WebRTC/SFU (LiveKit or similar) — voice rooms cannot be enabled.
