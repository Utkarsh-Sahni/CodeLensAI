# CodeLensAI — Step-by-Step Agent Playbooks

> Copy the playbook that matches your task. Follow steps in order. Stop when the task is done.

Works with any AI coding assistant. See also: [`AGENT-WORKFLOW.md`](./AGENT-WORKFLOW.md).

---

## Playbook A: Any new task (always start here)

| Step | Action | Read |
|------|--------|------|
| 1 | Confirm what's already done | `PROGRESS.md` (Next Steps + Completed summary) |
| 2 | Pick one app: api / web / worker / packages | — |
| 3 | Find the module | `grep` / `rg` symbol or route name |
| 4 | Read the service + controller (if API) | 2 files max |
| 5 | Make minimal change | Match neighboring code style |
| 6 | Verify | `pnpm type-check` from root |
| 7 | Update `PROGRESS.md` | Only if a milestone was completed |

**Stop condition:** Task works + type-check passes. Do not refactor unrelated code.

---

## Playbook B: API endpoint (NestJS)

| Step | Action | Files |
|------|--------|-------|
| 1 | Find sibling endpoint | `*.controller.ts` in target module |
| 2 | Read DTO pattern | `dto/*.dto.ts` if exists |
| 3 | Read service method | `*.service.ts` |
| 4 | Check auth | `session.guard.ts`, `@CurrentUserId()` usage in module |
| 5 | Add endpoint + service logic | Controller + service only |
| 6 | Wire module if new provider | `*.module.ts` |
| 7 | Verify | `cd apps/api && pnpm type-check` |

**Do not read:** other modules, full `app.module.ts` (unless registering new module).

---

## Playbook C: Webhook / GitHub integration

| Step | Action | Files |
|------|--------|-------|
| 1 | Read webhook handler | `webhooks/webhooks.service.ts` |
| 2 | Read signature verify | Same file — HMAC section |
| 3 | Read GitHub client | `github/github-api.service.ts` — only methods you need |
| 4 | Check queue enqueue | `reviews/review-queue.service.ts` |
| 5 | Change + verify idempotency | Re-delivery must not duplicate rows |
| 6 | Test mentally against PROGRESS Day 3 | opened / synchronize / closed / redelivery |

---

## Playbook D: Worker / review queue

| Step | Action | Files |
|------|--------|-------|
| 1 | Read job payload type | `packages/types/src/index.ts` → `ReviewJobData` |
| 2 | Read processor | `apps/worker/src/review-processor.ts` |
| 3 | Read enqueue side | `review-queue.service.ts`, `webhooks.service.ts` |
| 4 | For diff fetch | `repositories.service.ts` → diff method only |
| 5 | For Claude call | Edit processor; keep prompt in one place |
| 6 | Parse findings | Use Prisma enums from schema — don't invent severities |
| 7 | Verify | `pnpm type-check`; worker logs on job completion |

**Context tip:** Worker uses Prisma directly, not NestJS DI. Don't pull Nest services into worker unless shared via package.

---

## Playbook E: Database / Prisma schema change

| Step | Action | Files |
|------|--------|-------|
| 1 | Read current models | `apps/api/prisma/schema.prisma` — only affected models |
| 2 | Check cascade/index patterns | Existing `@@unique`, `@@index` in same file |
| 3 | Edit schema | Minimal diff |
| 4 | Generate migration | `cd apps/api && pnpm prisma migrate dev --name <name>` |
| 5 | Update shared types if API contract changed | `packages/types/src/index.ts` |
| 6 | Update services using the model | Grep model name — edit only those files |

**Do not read:** full migration history.

---

## Playbook F: Frontend page (Next.js)

| Step | Action | Files |
|------|--------|-------|
| 1 | Read target page | `apps/web/src/app/<route>/page.tsx` |
| 2 | Read API helper | `apps/web/src/lib/api.ts` |
| 3 | Match auth pattern | See `/dashboard/page.tsx` — `credentials: 'include'` |
| 4 | Edit page only | No new lib unless reused 2+ times |
| 5 | Verify | `cd apps/web && pnpm type-check` |

---

## Playbook G: Add env var

| Step | Action | Files |
|------|--------|-------|
| 1 | Add to config loader | `apps/api/src/config/configuration.ts` |
| 2 | Document (no secrets) | `apps/api/.env.example` |
| 3 | Use via `ConfigService` | Inject in service, not `process.env` in Nest |
| 4 | Worker-only vars | `apps/worker/src/*.ts` — document in `.env.example` if shared |

---

## Playbook H: Day 6 — Dashboard and polish (current milestone)

Follow in strict order:

| Step | Goal | Primary file |
|------|------|--------------|
| 1 | List recent reviews API (if missing) | `apps/api/src/modules/reviews/` |
| 2 | Show reviews on dashboard | `apps/web/src/app/dashboard/page.tsx` |
| 3 | Finding browser with filters | New page or dashboard section |
| 4 | Retry failed reviews endpoint | reviews module + queue re-enqueue |
| 5 | Post review comment to GitHub | `github-api.service.ts` |
| 6 | Error handling / logging | touched modules only |
| 7 | Update PROGRESS.md | Mark Day 6 items complete |

**Files to read first (and only these unless blocked):**

1. `PROGRESS.md` — Next Steps (Day 6)
2. `docs/API-ROUTES.md`
3. `apps/web/src/app/dashboard/page.tsx`
4. `apps/web/src/lib/api.ts`
5. `apps/api/src/modules/reviews/` — controller/service if they exist
6. `apps/api/src/modules/github/github-api.service.ts` — for PR comments

---

## Session handoff template

Paste at the start of any new agent session (Cursor, Claude Code, etc.):

```
Task: [one sentence]
App: api | web | worker | packages
Playbook: [A–H from docs/AGENT-STEPS.md]
Already read: PROGRESS.md, docs/ARCHITECTURE.md
Do not explore outside: [list 2–5 file paths]
```

Example:

```
Task: Show recent reviews on the dashboard
App: web + api
Playbook: H (Day 6), steps 1–2
Already read: PROGRESS.md, docs/API-ROUTES.md
Do not explore outside: dashboard/page.tsx, api.ts, reviews module
```
