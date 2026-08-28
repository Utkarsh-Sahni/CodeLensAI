# CodeLensAI — Claude Agent Workflow

> How Cursor/Claude should work on this repo to minimize context, token cost, and wasted exploration.

## Before touching code

1. **Read `PROGRESS.md` first** — it is the source of truth for what's done and what's next. Do not re-audit the whole repo.
2. **Identify the app boundary** — only one of: `apps/api`, `apps/web`, `apps/worker`, or `packages/*`.
3. **Never read these unless the task requires them:**
   - `pnpm-lock.yaml`
   - Full migration SQL files
   - `.env` (secrets)
   - Entire `node_modules/`
4. **Prefer targeted search over broad reads:**
   - `grep` for symbols/endpoints
   - Read 1–3 files max before proposing changes
5. **Match existing patterns** — NestJS modules in `apps/api/src/modules/`, shared types in `packages/types`.

---

## Repo map (read only what you need)

| Area | Path | When to open |
|------|------|--------------|
| Progress / roadmap | `PROGRESS.md` | Every new session |
| Auth | `apps/api/src/modules/auth/` | OAuth, sessions, guards |
| GitHub API | `apps/api/src/modules/github/` | API client, OAuth |
| Repositories | `apps/api/src/modules/repositories/` | Connect/disconnect, diffs |
| Webhooks | `apps/api/src/modules/webhooks/` | GitHub webhook receiver |
| Reviews + queue | `apps/api/src/modules/reviews/` | BullMQ enqueue |
| Worker | `apps/worker/src/` | Review processing, Claude calls |
| Schema | `apps/api/prisma/schema.prisma` | DB model changes only |
| Shared types | `packages/types/src/index.ts` | Cross-app contracts |
| Frontend | `apps/web/src/app/` | Pages and UI |
| Config | `apps/api/src/config/configuration.ts` | Env vars |

Domain deep-dives (read only when relevant):

| Topic | Doc |
|-------|-----|
| Auth + sessions | `docs/day-2-auth.md` |

Step-by-step playbooks: **`docs/CLAUDE-STEPS.md`**

---

## Context budget rules

| Rule | Why |
|------|-----|
| Max ~5 files read before first edit | Avoid loading half the monorepo |
| One module per task | Keeps diffs small and reviewable |
| Don't duplicate `PROGRESS.md` in chat | Link to it instead |
| Use `packages/types` for shared interfaces | Don't redefine types in api/worker/web |
| Skip `pnpm-lock.yaml` diffs | Lockfile changes are noise unless adding deps |

---

## Verification (run only what changed)

```bash
# From repo root — after API/worker/types changes
pnpm type-check

# After API module changes
cd apps/api && pnpm lint

# After web changes
cd apps/web && pnpm lint

# After schema changes
cd apps/api && pnpm prisma validate
```

Do **not** run full `pnpm build` unless the task spans multiple apps.

---

## Current focus (update when PROGRESS.md changes)

**Next milestone:** Day 5 — Claude integration in worker

Key files:

- `apps/worker/src/review-processor.ts` — Claude call + finding parser
- `apps/api/src/modules/repositories/repositories.service.ts` — `getPullRequestDiff`
- `apps/api/src/modules/ai/` — likely home for shared AI logic
- `packages/types/src/index.ts` — `ReviewJobData`, enums

---

## Anti-patterns (wastes tokens)

- Reading all modules to "understand the architecture" — use this doc + PROGRESS.md
- Re-explaining auth flow when task is webhooks-only — read `docs/day-2-auth.md` only if needed
- Loading entire `schema.prisma` for a controller tweak
- Creating new abstractions for one-off logic
- Adding tests/docs unless the task asks for them
