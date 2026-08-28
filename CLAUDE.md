# CodeLensAI — Claude Code Instructions (Optimized)

You are working on **CodeLensAI**, an AI-powered PR review platform (Next.js + NestJS + BullMQ worker + PostgreSQL + Redis).

---

## Start here (2 minutes)

1. **Read** `PROGRESS.md` — Next Steps section
2. **Pick playbook** from `docs/AGENT-STEPS.md` (A–H) matching your task
3. **Load context** from the table below based on what you're touching
4. **Follow the playbook exactly** — no exploring beyond the scope

---

## Context lookup table (read ONLY these docs)

| If you're touching... | Read | Don't read |
|---|---|---|
| API endpoints (NestJS) | `docs/API-ROUTES.md`, `docs/AGENT-STEPS.md` (Playbook B) | Full app.module.ts, other modules |
| Webhooks | `docs/AGENT-STEPS.md` (Playbook C), `docs/day-2-auth.md` | Full webhook history |
| Worker/queue | `docs/AGENT-STEPS.md` (Playbook D), `packages/types/src/index.ts` | Prisma migrations |
| Database schema | `docs/AGENT-STEPS.md` (Playbook E) | Migration history, full schema (grep what you need) |
| Frontend (Next.js) | `docs/AGENT-STEPS.md` (Playbook F), `docs/API-ROUTES.md` | Next.js docs (use existing pages as template) |
| Environment variables | `docs/AGENT-STEPS.md` (Playbook G) | Secrets, .env files |
| Dashboard / Day 6 | `docs/AGENT-STEPS.md` (Playbook H) | Prior days' implementation details |

---

## The rules

1. **Max 5 files before first edit** — use grep to find them
2. **One app per task** — api, web, worker, or packages
3. **Match neighboring code** — no drive-by refactors
4. **Verify only what changed** — `cd <app> && pnpm type-check`
5. **Never read:**
   - `pnpm-lock.yaml`
   - `.env` files
   - Full migration SQL
   - Entire app.module.ts unless registering a module

---

## Fast lookups (before asking questions)

```bash
# "What shape does a Review have?"
grep "model Review" apps/api/prisma/schema.prisma

# "What endpoints exist?"
cat docs/API-ROUTES.md

# "How do I call the API from the web?"
grep -A 5 "export function fetch" apps/web/src/lib/api.ts

# "What environment variables are there?"
grep "^[A-Z_]*=" apps/api/.env.example | cut -d= -f1

# "How does auth work?"
grep "SessionGuard\|@CurrentUserId" apps/api/src/modules/auth/*.ts
```

---

## Verification (minimal)

```bash
# Always run after edits
cd <affected-app> && pnpm type-check

# Only if you changed schema
cd apps/api && pnpm prisma validate

# Only if you touched eslint-ignored code
cd apps/api && pnpm lint
```

---

## Playbook index

| Playbook | Task | When to use |
|---|---|---|
| **A** | Any new task | Always start here first |
| **B** | Add NestJS endpoint | New API route needed |
| **C** | Webhook / GitHub change | Modifying webhook receiver or GitHub client |
| **D** | Worker / queue logic | Claude integration, job processing |
| **E** | Database schema | New model or field |
| **F** | Frontend page | New page or modify existing |
| **G** | Add env variable | New config needed |
| **H** | Day 6 dashboard & polish | Current active milestone |

See `docs/AGENT-STEPS.md` for full step-by-step playbooks.

---

## Session template (paste at start of new session)

```
Task: [one sentence]
Playbook: [A–H]
Scope: [2–5 file paths]

Already read: PROGRESS.md, docs/AGENT-STEPS.md
```

Example:

```
Task: Add endpoint to list recent reviews
Playbook: B (API endpoint)
Scope: reviews.controller.ts, reviews.service.ts

Already read: PROGRESS.md, docs/API-ROUTES.md
```

---

## Key paths (copy to context)

| What | Path |
|---|---|
| Webhook → queue | `apps/api/src/modules/webhooks/webhooks.service.ts` |
| Queue → worker | `apps/worker/src/review-processor.ts` |
| GitHub API | `apps/api/src/modules/github/github-api.service.ts` |
| Types contract | `packages/types/src/index.ts` |
| Dashboard | `apps/web/src/app/dashboard/page.tsx` |
| API helper | `apps/web/src/lib/api.ts` |
| Config | `apps/api/src/config/configuration.ts` |
| Schema | `apps/api/prisma/schema.prisma` |
| All routes | `docs/API-ROUTES.md` |
| Progress | `PROGRESS.md` |

---

## Current milestone

**See `PROGRESS.md` → Next Steps** for what's being worked on.

Currently: **Day 6 — Dashboard and polish**.
