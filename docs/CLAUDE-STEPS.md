# CodeLensAI — Step-by-Step Agent Playbooks

> Copy the playbook that matches your task. Follow steps in order. Stop when the task is done.

See also: [`CLAUDE-WORKFLOW.md`](./CLAUDE-WORKFLOW.md) for principles and repo map.

---

## Playbook A: Any new task (always start here)

| Step | Action | Read |
|------|--------|------|
| 1 | Confirm what's already done | `PROGRESS.md` (Next Steps section only) |
| 2 | Pick one app: api / web / worker / packages | — |
| 3 | Find the module | `grep` symbol or route name |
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
| 4 | Check auth | `session.guard.ts`, `@CurrentUser()` usage in module |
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
| 6 | Test mentally against PROGRESS Day 3 table | opened / synchronize / closed / redelivery |

---

## Playbook D: Worker / review queue (Day 4–5)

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

## Playbook H: Day 5 — Claude integration (current milestone)

Follow in strict order:

| Step | Goal | Primary file |
|------|------|--------------|
| 1 | Replace placeholder diff with real GitHub diff | `repositories.service.ts` or API endpoint worker can call |
| 2 | Cap diff size for token budget | Same — enforce max bytes/lines before Claude |
| 3 | Build review prompt | `review-processor.ts` |
| 4 | Call `@anthropic-ai/sdk` | `review-processor.ts` — already stubbed |
| 5 | Harden finding parser | `parseFindingsFromResponse()` |
| 6 | Persist `Finding` rows | Already in processor — verify against schema |
| 7 | Post GitHub review comment | `github-api.service.ts` — new method |
| 8 | Handle failures | Set `Review.status = FAILED`, log error |
| 9 | Update PROGRESS.md | Mark Day 5 complete |

**Files to read (and only these):**

1. `PROGRESS.md` — Day 5 section
2. `packages/types/src/index.ts`
3. `apps/worker/src/review-processor.ts`
4. `apps/api/src/modules/repositories/repositories.service.ts` — diff method
5. `apps/api/prisma/schema.prisma` — `Review`, `Finding` models
6. `apps/api/src/modules/github/github-api.service.ts` — if posting comments

**Do not read:** auth module, web frontend, docker-compose, CI workflows.

---

## Session handoff template

When starting a new Cursor chat, paste:

```
Task: [one sentence]
App: api | web | worker | packages
Playbook: [A–H from CLAUDE-STEPS.md]
Already read: PROGRESS.md
Do not explore outside: [list 2–5 file paths]
```

Example:

```
Task: Wire real PR diff into worker before Claude call
App: worker + api
Playbook: H (Day 5), steps 1–3
Already read: PROGRESS.md
Do not explore outside: review-processor.ts, repositories.service.ts, packages/types
```
