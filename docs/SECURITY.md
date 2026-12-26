# GameHub PRO — Security model (RC1)

This document describes what RC1 protects, how, and what it does not cover yet.

## Accounts and sessions

- Passwords are hashed with **scrypt** (N=16384, r=8, p=1, 64-byte key, 16-byte random salt)
  using Node's built-in `crypto`. Stored format: `scrypt$N$r$p$salt$hash`. Verification uses
  `timingSafeEqual`. Minimum length 10, must contain a letter and a digit.
- Sessions are **opaque 32-byte random tokens**. Only the SHA-256 hash is stored in the
  `Session` table, so a database leak cannot be replayed. The raw token lives in the
  `gh_session` cookie: `HttpOnly`, `SameSite=Lax`, `Secure` in production, `Path=/`,
  30-day sliding expiry (refreshed when under half the lifetime remains).
- Sign-out deletes the session row and clears the cookie. Expired sessions are deleted on
  next use.
- Login failures return one generic message (`Invalid email or password.`) and take
  roughly the same time for unknown emails (dummy hash compare).

## Request protection

- **CSRF:** cookie-authenticated writes (`POST`) must carry an `Origin` header that matches
  the request host (`assertSameOrigin`), on top of `SameSite=Lax` cookies.
- **Body size:** `readJsonBody` rejects bodies over the route cap — checked via
  `Content-Length` and again while streaming, cancelling the stream as soon as the cap is
  crossed. Caps: AI 16 KB (`AI_MAX_BODY_BYTES`), auth 4 KB, messages 2 KB, wishlist/cart/RSVP 1 KB.
- **Validation:** every body is parsed with zod (`src/lib/validation.ts`). Catalog ids and
  event ids are checked against the server-side catalog, not trusted from the client.
- **Security headers** (next.config.ts): `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy` (camera/mic/geolocation off), `Cross-Origin-Opener-Policy: same-origin`,
  `poweredByHeader: false`, `Cache-Control: no-store` on `/api/*`.
  A strict Content-Security-Policy is **not** set yet — add one with nonces before a public launch.

## Rate limiting

Durable fixed-window buckets in the `RateLimitBucket` table (survives restarts; works across
instances sharing the database). Keys:

| Scope | Key | Default |
| --- | --- | --- |
| AI chat | `ai:user:<userId>` | 12 per 5 min |
| Login | `login:ip:<ip>` | 10 per 15 min |
| Register | `register:ip:<ip>` | 5 per hour |
| Wishlist/cart/RSVP writes | `writes:user:<userId>` | 120 per min |
| Chat messages | `messages:user:<userId>` | 10 per 10 s |

Blocked requests get `429` with `Retry-After`, `X-RateLimit-Limit/Remaining/Reset`.
`X-Forwarded-For` is trusted for IPs — deploy behind a proxy that overwrites that header
(e.g. Vercel, nginx with `proxy_set_header X-Forwarded-For $remote_addr`).

Known limitation: the read-then-write bucket update is not atomic under high concurrency,
so a burst can overshoot a limit by a few requests. Move to a single SQL `UPDATE ... WHERE
count < limit` (or Redis `INCR`) before large-scale exposure.

## AI cost controls

Before calling Sarvam the route checks, in order: authentication → per-user rate limit →
body cap + schema → provider key present → daily budget.

Budget (IST day, resets at midnight IST):
- `AI_DAILY_REQUESTS_PER_USER` (default 40 requests)
- `AI_DAILY_TOKENS_PER_USER` (default 30 000 tokens)
- `AI_DAILY_TOKENS_GLOBAL` (default 500 000 tokens)

Every call writes an `AiRequest` row (model, status, prompt/completion/total tokens, latency)
and rolls up `AiDailyUsage`. When the provider omits `usage`, tokens are estimated at
`ceil(chars / 4)`. Failed and timed-out calls still consume a request.

Timeout: `AI_TIMEOUT_MS` (default 20 s) via `AbortController` + the SDK's
`timeoutInSeconds`; `maxRetries: 0` so a slow provider is never retried into double spend;
`max_tokens` capped at `AI_MAX_OUTPUT_TOKENS` (default 512).

## Audit log

`AuditLog` records `auth.register`, `auth.login`, `auth.login_failed`, `auth.logout`
with user id, IP and time. Writes are best-effort and never block the request.

## Data

- Stored: email, display name, password hash, session metadata (IP, user agent),
  wishlist/cart/RSVP rows, chat messages, AI usage, rate-limit buckets, audit log.
- SQLite (`prisma/dev.db`) for local/dev. Use PostgreSQL for production by changing the
  `provider` in `prisma/schema.prisma` and `DATABASE_URL`; run `prisma migrate deploy`.
- No third-party analytics, no payment data, no provider tokens are stored in RC1.

## Deployment checklist

1. Set `DATABASE_URL` (PostgreSQL) and `SARVAM_API_KEY` in server-side env only. Never commit `.env`.
2. Rotate any Sarvam key that was ever shared in chat.
3. Run `prisma migrate deploy` (or `db push` for a first setup) before starting.
4. Serve over HTTPS — the session cookie is only `Secure` when `NODE_ENV=production`.
5. Put the app behind a proxy that sets `X-Forwarded-For` and `Host`.
6. Review the rate-limit and AI budget defaults against your expected traffic.

## Reporting

Security issues: open a private advisory on the repository (GitHub → Security → Report a vulnerability).

## Additions in RC2–RC6

- **Voice input** (`POST /api/ai/transcribe`): session required, per-user rate limit
  (8 per 5 min), body cap `AI_MAX_AUDIO_BYTES` (1.5 MB), 30 s timeout, `maxRetries: 0`.
  The audio clip is sent to Sarvam and is not written to the database or disk.
- **Account export / deletion**: `GET /api/account` returns the signed-in user's own rows;
  `DELETE /api/account` requires `{"confirm":"DELETE"}` and deletes the user (all child
  rows cascade). Both require a session; the delete also checks Origin.
- **Chat stream** (`GET /api/messages/stream`): SSE, session required, read-only, closes
  after 55 s and lets the browser reconnect. Messages are still written only through the
  rate-limited, moderated `POST /api/messages`.
- **Moderation**: server-side blocklist + whitespace/control-character cleanup before a
  message is stored (`src/lib/moderation.ts`). A starter filter, not a moderation service.
- **Matchmaking**: joining the queue requires a session and a per-user rate limit; a user
  can only be in one queue entry at a time; stale entries expire after 5 minutes.
- **Points and receipts**: points are awarded server-side only, once per idempotency key.
  Receipts are HMAC-SHA256 signed with `RECEIPT_SECRET` (set it in production; without it
  production issues receipts unsigned and logs an error). Points have no cash value.
- **PWA service worker** never caches `/api/*` responses and is only served from the
  same origin.

Still not set: a Content-Security-Policy header. Add one with nonces before a public launch.
