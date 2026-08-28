# CodeLensAI — API Routes

Base URL: `http://localhost:3001` (dev). All paths relative to root.

## Health

| Method | Path | Auth | Handler | Notes |
|--------|------|------|---------|-------|
| GET | `/health` | — | `health/health.controller.ts` | Returns `{ status: "ok" }` |

## Auth

| Method | Path | Auth | Handler | Notes |
|--------|------|------|---------|-------|
| GET | `/auth/github` | — | `auth/auth.controller.ts` | 302 to GitHub; sets state cookie |
| GET | `/auth/github/callback` | — | `auth/auth.controller.ts` | Verifies state, sets session, redirects to web |
| GET | `/auth/me` | session | `auth/auth.controller.ts` | 401 if unauthenticated; user profile only |
| POST | `/auth/logout` | — | `auth/auth.controller.ts` | Clears session cookie |

## Repositories

All require `SessionGuard` (session cookie).

| Method | Path | Auth | Handler | Notes |
|--------|------|------|---------|-------|
| GET | `/repositories` | session | `repositories/repositories.controller.ts` | Connected repos |
| GET | `/repositories/available` | session | `repositories/repositories.controller.ts` | GitHub repos user can connect |
| POST | `/repositories` | session | `repositories/repositories.controller.ts` | Body: `{ fullName }` — connect + install webhook |
| DELETE | `/repositories/:id` | session | `repositories/repositories.controller.ts` | 204 — disconnect + remove webhook |

## Webhooks

| Method | Path | Auth | Handler | Notes |
|--------|------|------|---------|-------|
| POST | `/webhooks/github` | HMAC | `webhooks/webhooks.controller.ts` | 202; `X-GitHub-Event`, `X-Hub-Signature-256` required |

Webhook events:

| Event | Behavior |
|-------|----------|
| `ping` | Verify signature against any connected repo |
| `pull_request` | Upsert PR + Review; enqueue on opened/reopened/synchronize |
| Other | 202 ignored (no retry storm) |

## Web frontend routes (Next.js, port 3000)

| Path | File | Notes |
|------|------|-------|
| `/` | `apps/web/src/app/page.tsx` | Landing |
| `/login` | `apps/web/src/app/login/page.tsx` | GitHub OAuth link |
| `/dashboard` | `apps/web/src/app/dashboard/page.tsx` | Requires `/auth/me` |

Web calls API via `apps/web/src/lib/api.ts` with `credentials: 'include'`.
