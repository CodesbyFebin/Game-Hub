# GameHub Ultimate MAX — RC1: Secure Foundation

**Version:** 0.2.0-rc.1 · **Date:** 2026-12-26 · **Base commit:** `a612ab9`

RC1 closes the security and persistence gaps found in the repository audit. It does **not**
add new gameplay features: the catalog is still the same 8 labelled sample titles and every
unverified surface is still marked as a preview.

## What RC1 delivers

| Area | Delivered |
| --- | --- |
| Authentication | Email + password accounts, scrypt hashing, opaque session tokens stored hashed, httpOnly SameSite=Lax cookies, sliding 30-day expiry, sign-out revokes the session |
| Authorization | `/api/ai/chat` requires a signed-in user (401 otherwise); every write endpoint requires a session |
| Rate limiting | Durable fixed-window buckets in the database: AI (per user), login (per IP), register (per IP), writes (per user), chat messages (per user) |
| AI budget | Per-user daily requests + tokens and a global daily token cap, enforced before the provider call from an auditable `AiRequest` ledger |
| Request limits | Streaming body cap (`AI_MAX_BODY_BYTES`, default 16 KB) checked against Content-Length and while reading; zod validation of every body |
| Timeouts | Provider call aborted after `AI_TIMEOUT_MS` (default 20 s), `maxRetries: 0`, bounded `max_tokens` |
| Persistence | Prisma + SQLite: users, sessions, wishlist, cart, event RSVPs, chat messages, AI usage ledger, rate-limit buckets, audit log |
| Reproducible builds | `package-lock.json` committed, `npm ci` in CI, `prisma generate` wired into `postinstall`, `build` and `typecheck` |
| Tests | 49 Vitest tests: pure policy units, validation, HTTP body limits, CSRF origin check, plus a Prisma integration suite on a temporary SQLite database |
| Lint | ESLint 9 flat config with `eslint-config-next` (core-web-vitals + TypeScript), run in CI |
| 404 handling | Unknown paths render `not-found.tsx` instead of the home screen |
| Catalog correctness | Free Games shows only free titles; LowRAM filters by a real RAM budget (4/8/16 GB) against per-game `minRamGb`; "1000+ Library" is now "All Games" with an accurate count |
| Event timezone | Events are scheduled and filtered in IST, so "Today" is today in India, not the server's UTC day |
| Dialog accessibility | Game-detail modal traps Tab, closes on Escape, restores focus, and is labelled with `aria-labelledby` |

## Audit findings status

| # | Finding | RC1 status |
| --- | --- | --- |
| 1 | AI endpoint lacks authentication | **Fixed** — session required, 401 otherwise |
| 2 | No AI request rate limiting | **Fixed** — durable per-user bucket, 429 + Retry-After |
| 3 | No AI usage budget enforcement | **Fixed** — per-user + global daily token caps, ledger recorded |
| 4 | No explicit request body size limit | **Fixed** — streaming cap on the AI route and small caps on all other bodies |
| 5 | No explicit AI timeout policy | **Fixed** — AbortController + SDK `timeoutInSeconds`, no retries |
| 6 | Prisma mentioned but absent | **Fixed** — `prisma/schema.prisma`, generated client, `db push` |
| 7 | Wishlist, cart and RSVPs use React state | **Fixed** — persisted per user; anonymous use stays session-local and is labelled |
| 8 | Social messaging is local only | **Partly** — messages are authenticated and persisted; real-time delivery is RC4 |
| 9 | All 14 provider connections disabled | **Open by design** — RC5 (needs provider approvals and OAuth config) |
| 10 | Marketplace checkout disabled | **Open by design** — RC5 |
| 11 | Rewards and leaderboard illustrative | **Open by design** — RC5 (server-authoritative scoring) |
| 12 | No automated application tests | **Fixed** — unit + integration suites, run in CI |
| 13 | No dependency lockfile | **Fixed** — `package-lock.json` committed, `npm ci` in CI |
| 14 | Unknown routes display home | **Fixed** — proper 404 |
| 15 | ESLint script without declared dependency | **Fixed** — ESLint 9 + `eslint-config-next`, passing |
| 16 | Free Games page includes paid titles | **Fixed** — free-only filter with tests |
| 17 | LowRAM mode uses the same catalog | **Fixed** — RAM budget filter (4/8/16 GB) against `minRamGb` |
| 18 | Today filter includes tomorrow's events | **Fixed** — IST-aware `Today` / `Upcoming` filters with tests |
| 19 | Modal lacks keyboard focus management | **Fixed** — focus trap, Escape, focus restore |
| 20 | 1000+ Library contains eight sample titles | **Fixed** — renamed to "All Games", count shown from the catalog |

## Not in RC1

- Original `GameHub_PRO_Reference_UI_Rebuild.zip` archive and the 35-page design playbook
  were not available; RC1 builds on the public repository as it stands.
- Real-time messaging, voice rooms, matchmaking (RC4).
- Provider OAuth adapters, checkout, reward ledger (RC5).
- Cross-browser E2E, PWA install, offline browsing, performance work (RC2 / RC6).
- AI response streaming and Malayalam voice (RC3).

## Running it

```bash
npm ci
cp .env.example .env          # fill DATABASE_URL; add SARVAM_API_KEY for AI
npx prisma db push            # creates prisma/dev.db
npm run dev                   # http://localhost:3000
```

Open `/login` to create an account. The AI assistant needs a signed-in session **and** a
server-side `SARVAM_API_KEY`; without the key the endpoint answers 503 `ai_not_configured`.

## Checks run for this release

- `npm run lint` — clean
- `npm run typecheck` — clean
- `npm test` — 49 passed (7 files, incl. Prisma integration suite)
- `npm run build` — production build succeeds, all routes compile
- Live server smoke test (`next start` + curl): register 201, duplicate 409, login rate limit
  429 after 10 attempts, unauthenticated AI 401, AI without key 503, oversized body 413,
  cross-origin POST 403, unknown route 404, wishlist/cart/RSVP/message persistence, logout
  revokes the session
- Headless Chromium screenshots at 1280×1000 and 360×800: home, login, low-RAM library,
  events, 404 — no console errors other than the intentional 404
