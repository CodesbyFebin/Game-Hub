# GameHub PRO

Gaming dashboard, unified library, community, events, Arena, marketplace and Sarvam-powered AI.

> **Development status — MAX (v0.3.0):** The screens are still a labelled design preview
> built on an 8-title sample catalog. RC1 added the secure foundation (accounts, sessions,
> database, persistent data, AI guardrails). RC2–RC6 add the personal library, hardware
> compatibility, AI language/voice/privacy controls, live chat, matchmaking, the points
> ledger with signed receipts and the PWA. Provider OAuth, payments and voice rooms remain
> blocked on external credentials and stay marked as not configured.

See [docs/RC1_RELEASE_NOTES.md](docs/RC1_RELEASE_NOTES.md) and
[docs/RC2_RC6_RELEASE_NOTES.md](docs/RC2_RC6_RELEASE_NOTES.md) for what changed, and
[docs/SECURITY.md](docs/SECURITY.md) for the security model.

## Quick start

```bash
npm ci
cp .env.example .env        # set DATABASE_URL, RECEIPT_SECRET; add SARVAM_API_KEY for AI + voice
npx prisma db push          # creates prisma/dev.db
npm run dev                 # http://localhost:3000
```

Create an account at `/login`. The AI assistant requires a signed-in session and a
server-side `SARVAM_API_KEY`; without the key `/api/ai/chat` answers `503 ai_not_configured`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` / `npm start` | Production build and server (`prisma generate` runs first) |
| `npm run lint` | ESLint 9 (`eslint-config-next`) |
| `npm run typecheck` | `prisma generate` + `tsc --noEmit` |
| `npm test` | Vitest unit + Prisma integration suites (69 tests) |
| `npm run db:push` | Push `prisma/schema.prisma` to the database |

## What is real

- Accounts, login/logout, sessions (scrypt + hashed session tokens)
- Persistent wishlist, cart, event RSVPs, personal library and chat messages
- AI chat guarded by auth, rate limits, daily token budgets, body caps and timeouts;
  replies grounded in the catalog + your hardware profile; 9 reply languages;
  voice input via Sarvam speech-to-text (needs `SARVAM_API_KEY`)
- Live chat over Server-Sent Events with server-side moderation
- Matchmaking queue with server-side pairing
- Points ledger (idempotent, server-authoritative) + HMAC-signed achievement receipts
- Hardware compatibility estimates (RAM, storage, GPU) in LowRAM mode and the game dialog
- IST-aware event scheduling, free-only discovery, 404 page, accessible dialog
- PWA: installable manifest, service worker, offline app shell

## What is still a preview

- 8 sample game titles; provider OAuth imports not configured (no adapter is authorized)
- Checkout disabled; no payment provider
- Voice rooms need a WebRTC/SFU provider; leaderboard is illustrative
- Tournament brackets and anti-cheat are not built

## Stack

Next.js 16, React 19, TypeScript, Prisma 6 (SQLite locally; PostgreSQL for production),
zod, Sarvam AI (server-side only: chat + speech-to-text), Vitest, ESLint 9, PWA
(manifest + service worker).

## Security

Do not commit `.env`, `.env.local`, access tokens, session secrets, or production credentials.
Rotate any key that was previously shared in chat.
