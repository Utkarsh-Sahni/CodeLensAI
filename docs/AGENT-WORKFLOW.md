# CodeLensAI — Agent Workflow (Optimized)

> How any AI coding assistant should work on this repo to minimize context, tokens, and wasted exploration.

Works with **Claude Code**, **Cursor**, **Copilot**, or any agent.

---

## Session start checklist (2 min)

1. **Load `PROGRESS.md`** → Next Steps section (source of truth)
2. **Load `docs/AGENT-STEPS.md`** → pick playbook A–H matching your task
3. **Load `docs/API-ROUTES.md`** (if touching API endpoints)
4. **Do not read:**
   - `pnpm-lock.yaml` (lock files are noise unless adding deps)
   - Full migration SQL files
   - `.env` files (secrets)
   - Architecture deep-dives unless actually blocked

---

## The 5-file rule

**Before first edit:** read ≤5 files total. Use grep to find them.

| Task | Files to read | How to find |
|------|---|---|
| Add API endpoint | 1 sibling controller, 1 service | `grep -r "POST.*repository" apps/api/src/modules` |
| Edit page | target page, `lib/api.ts` | `ls apps/web/src/app/<route>/page.tsx` |
| Worker change | `review-processor.ts`, types | `find apps/worker/src -name "*.ts"` |
| Schema change | affected models only | `grep "model Review" apps/api/prisma/schema.prisma` |
| New env var | `configuration.ts`, `.env.example` | `ls apps/api/src/config/` |

---

## Repo map (copy to your context)

```
apps/api/src/modules/
  ├── auth/              OAuth, JWT session, encryption
  ├── github/            GitHub API client
  ├── repositories/      Repo connect/disconnect, diffs
  ├── webhooks/          GitHub webhook receiver
  ├── reviews/           BullMQ queue enqueue
  └── ...
apps/worker/src/
  ├── main.ts            Queue listener
  └── review-processor.ts Claude integration
apps/web/src/app/
  ├── page.tsx           Landing
  ├── login/page.tsx     OAuth flow
  └── dashboard/page.tsx Main UI
packages/types/src/index.ts  Shared contracts (ReviewJobData, etc.)
apps/api/prisma/schema.prisma Database schema
docs/API-ROUTES.md      All endpoints
docs/ARCHITECTURE.md    Data flow diagram
```

---

## Token-saving patterns

### Pattern 1: Find a sibling, copy the structure

**Task:** Add a new GET endpoint to the repositories module

**Don't:** Read the entire module, then design

**Do:**
```bash
grep -A 10 "@Get" apps/api/src/modules/repositories/repositories.controller.ts
# → See one GET method, copy its structure
```

### Pattern 2: Use types to avoid redundant reads

**Task:** Queue a review job from the webhook

**Don't:** Read both webhook and worker to understand the contract

**Do:**
```bash
grep "ReviewJobData\|REVIEW_QUEUE_NAME" packages/types/src/index.ts
# → See the exact shape you need to enqueue
```

### Pattern 3: Grep for the exact method, not the whole service

**Task:** Call GitHub API to fetch a PR diff

**Don't:** Read all of `github-api.service.ts`

**Do:**
```bash
grep -A 5 "getPullRequestDiff" apps/api/src/modules/github/github-api.service.ts
# → Read just that method signature
```

### Pattern 4: Use playbooks to skip decision-making

See a task? Don't think about what to do. Just:

1. Check `PROGRESS.md` → what's done?
2. Match task to **Playbook A–H** in `docs/AGENT-STEPS.md`
3. Follow the exact file list (no exploring beyond it)

---

## Verification (minimal)

```bash
# After ANY change to ts/tsx
cd <affected-app> && pnpm type-check

# After schema change only
cd apps/api && pnpm prisma validate

# After adding a new module/service only
cd apps/api && pnpm lint
```

Do **not** run `pnpm build` or `pnpm test` unless the task explicitly asks.

---

## Anti-patterns (huge token waste)

| Anti-pattern | Cost | Fix |
|---|---|---|
| "Let me understand the full architecture first" | 5k tokens on docs you don't need | Use `PROGRESS.md` + playbook only |
| Read full service because one method is relevant | 2k tokens per service | Grep the method, read 5 lines |
| Load entire schema for a single model change | 1k tokens | Grep model name, read 20 lines |
| Explore neighboring code "for context" | 2k tokens | Follow playbook strictly, no deviation |
| Explain your understanding back to user | 500 tokens | Just make the change, verify, done |
| Add error handling/logging/tests not in task | 1k tokens + noise in diff | Skip unless explicitly asked |

---

## Current milestone

**See `PROGRESS.md` → Next Steps for the active task list.**

As of last update: **Day 6 — Dashboard and polish**.

---

## Example: Add a dashboard endpoint (Day 6)

```
Task: Show recent reviews on dashboard
App: api + web
Playbook: H (steps 1–2)

File 1: Read docs/API-ROUTES.md → see what endpoints exist
File 2: Read apps/api/src/modules/reviews/reviews.controller.ts (or grep if missing)
File 3: Read apps/web/src/app/dashboard/page.tsx
File 4: Read apps/web/src/lib/api.ts → API call pattern
File 5: [Choose ONE] Either add endpoint to API or fetch from existing reviews endpoint

Verify: cd apps/api && pnpm type-check (if API change)
        cd apps/web && pnpm type-check (if web change)
```

---

## Fast context lookups (before asking for help)

| Question | Grep first |
|---|---|
| "What's the shape of a review object?" | `grep "model Review" apps/api/prisma/schema.prisma` |
| "What auth does this endpoint use?" | `grep "SessionGuard\|@CurrentUserId" apps/api/src/modules/<module>` |
| "How do I call the API from the web?" | `grep "fetch\|ApiError" apps/web/src/lib/api.ts` |
| "What environment variables exist?" | `grep "^[A-Z_]*:" apps/api/.env.example` |
| "What queue jobs are there?" | `grep "ReviewJobData\|REVIEW_QUEUE" packages/types/src/index.ts` |

---

## Handoff template (for new sessions)

Paste this in any new coding agent session:

```
Task: [one sentence]
App: api | web | worker | packages
Playbook: [A–H from docs/AGENT-STEPS.md]
Scope: [2–5 file paths you'll touch]

Already read: PROGRESS.md, docs/AGENT-STEPS.md
Do not explore outside the scope above.
```

Example:

```
Task: Add recent-reviews endpoint and show on dashboard
App: api + web
Playbook: H (steps 1–2)
Scope: reviews.controller.ts, dashboard/page.tsx, lib/api.ts

Already read: PROGRESS.md, docs/API-ROUTES.md
```
