# GameHub PRO

Gaming dashboard, unified library, community, events, Arena, marketplace and Sarvam-powered AI.

> **Development status — RC1 (v0.2.0-rc.1):** The interactive screens are still a labelled
> design preview built on an 8-title sample catalog. RC1 adds the secure foundation:
> accounts, sessions, a real database, persistent wishlist/cart/RSVPs/chat, AI rate limits
> and token budgets. Visual reference screenshots are concepts, not proof of live rewards,
> provider connections, or game entitlements.

See [docs/RC1_RELEASE_NOTES.md](docs/RC1_RELEASE_NOTES.md) for what changed and
[docs/SECURITY.md](docs/SECURITY.md) for the security model.

## Quick start

```bash
npm ci
cp .env.example .env        # set DATABASE_URL; add SARVAM_API_KEY for AI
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
| `npm test` | Vitest unit + Prisma integration suites (49 tests) |
| `npm run db:push` | Push `prisma/schema.prisma` to the database |

## What is real in RC1

- Accounts, login/logout, sessions (scrypt + hashed session tokens)
- Persistent wishlist, cart, event RSVPs and GameHub Connect messages (per signed-in user)
- AI chat guarded by auth, rate limits, daily token budgets, body caps and timeouts
- IST-aware event scheduling, free-only discovery, RAM-budget LowRAM filter, 404 page
- Accessible game-detail dialog (focus trap, Escape, focus restore)

## What is still a preview

- 8 sample game titles; no provider imports or entitlements
- All 14 provider connections disabled, checkout disabled, rewards/leaderboard illustrative
- Chat is persisted but not real-time; no voice rooms
- AI voice / Malayalam features arrive in RC3

## Stack

Next.js 16, React 19, TypeScript, Prisma 6 (SQLite locally; PostgreSQL for production),
zod, Sarvam AI (server-side only), Vitest, ESLint 9.

## Security

Do not commit `.env`, `.env.local`, access tokens, session secrets, or production credentials.
Rotate any key that was previously shared in chat.
