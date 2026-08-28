# CodeLensAI — Instructions for AI Assistants (All Tools)

Entry point for **Claude Code**, **Cursor**, **Copilot**, or any coding agent.

---

## Quick start (2 minutes)

1. **Load source of truth:** `PROGRESS.md` (Next Steps + Completed sections)
2. **Choose your playbook:** `docs/AGENT-STEPS.md` → match task to A–H
3. **Context rules:**
   - Read ≤5 files before editing
   - Use grep to find them (fast)
   - Follow playbook scope strictly
4. **Verify after:** `cd <app> && pnpm type-check`

---

## Core rules

| Rule | Saves tokens | How |
|---|---|---|
| Max 5 files | 3k+ | grep before reading; follow playbook scope |
| One app/module per task | 2k+ | api OR web OR worker, not all three |
| Use `docs/` instead of exploring | 5k+ | API-ROUTES.md > grep > full codebase |
| Match existing patterns | 1k+ | Copy sibling code structure, no refactors |
| Verify only what changed | 1k+ | type-check app folder, not full build |

**Never read unless the task requires it:**
- `pnpm-lock.yaml`
- `.env` or `.env.example` (lookup vars in `docs/AGENT-STEPS.md` Playbook G)
- Full migration history
- Entire `schema.prisma` (grep the model you need)

---

## Monorepo layout (for reference)

```
apps/
  ├── api/           NestJS backend (auth, repos, webhooks, reviews queue)
  ├── web/           Next.js frontend (pages, dashboard)
  └── worker/        BullMQ consumer (Claude review processing)
packages/
  └── types/         Shared TypeScript contracts
docs/
  ├── AGENT-STEPS.md Playbooks A–H (follow these exactly)
  ├── AGENT-WORKFLOW.md Token-saving patterns
  ├── API-ROUTES.md  All endpoints (faster than grep)
  ├── ARCHITECTURE.md System diagram (if architecture is unclear)
  └── day-2-auth.md  Auth details (if touching auth)
PROGRESS.md          What's done, what's next (load first)
CLAUDE.md            This page but condensed (if using Claude)
```

---

## Playbook chooser (pick exactly one)

| Your task | Playbook | File list |
|---|---|---|
| New task, any type | **A** | Start here; lists all steps |
| Add NestJS endpoint | **B** | controller, service, DTO, module |
| GitHub webhook or API | **C** | webhook/service, github/api, reviews/queue |
| Worker / review job | **D** | types (ReviewJobData), review-processor, webhooks (enqueue) |
| Database schema | **E** | schema.prisma, type contract, services using model |
| Frontend page | **F** | page.tsx, lib/api.ts |
| Add env variable | **G** | configuration.ts, .env.example |
| Day 6 dashboard | **H** | dashboard/page.tsx, api.ts, reviews module |

**Don't guess.** Read your playbook in full before opening files.

---

## Session handoff template

**Paste this in a fresh agent session (Claude Code, Cursor, etc.):**

```
Task: [one sentence]
App: api | web | worker | packages
Playbook: [A–H from docs/AGENT-STEPS.md]
Scope: [list 2–5 files you'll touch]

Already read: PROGRESS.md, docs/AGENT-STEPS.md
Do not explore outside scope.
```

**Example:**

```
Task: Add endpoint to list recent reviews and show on dashboard
App: api + web
Playbook: H (Day 6, steps 1–2)
Scope: reviews.controller.ts, reviews.service.ts, dashboard/page.tsx, lib/api.ts

Already read: PROGRESS.md, docs/API-ROUTES.md
```

---

## When to read what (lookup table)

| Need | Doc | Don't use |
|---|---|---|
| "What's the next task?" | `PROGRESS.md` → Next Steps | Commits, git log |
| "What endpoints exist?" | `docs/API-ROUTES.md` | Grep `.controller.ts` |
| "How does auth work?" | `docs/day-2-auth.md` (or grep SessionGuard) | Read full auth module |
| "What's the review job shape?" | `grep ReviewJobData packages/types/src/index.ts` | Read worker |
| "System overview?" | `docs/ARCHITECTURE.md` | Trace through modules |
| "Step-by-step for my task?" | `docs/AGENT-STEPS.md` (Playbook A–H) | Design from scratch |
| "Steps for a specific task?" | `docs/AGENT-STEPS.md` (Playbook matching your task) | — |

---

## Verification commands (minimal)

```bash
# After editing TypeScript or TSX
cd <affected-app> && pnpm type-check

# Example
cd apps/api && pnpm type-check
cd apps/web && pnpm type-check

# If you changed schema only
cd apps/api && pnpm prisma validate

# Do NOT run (unless asked)
pnpm build              # Full build
pnpm test               # Tests
pnpm lint               # Linting (only if playbook says to)
```

---

## Fast context patterns

Before asking "how do I X?", try these:

```bash
# Find recent commits in an area
git log --oneline apps/api/src/modules/reviews | head -5

# See what one file does
head -30 apps/api/src/modules/reviews/reviews.service.ts

# Grep for a symbol
grep -r "getCurrentUser\|@CurrentUserId" apps/api/src/modules

# Check if a file exists
ls apps/api/src/modules/reviews/reviews.controller.ts 2>/dev/null && echo "exists"

# See endpoint pattern
grep -A 8 "constructor" apps/api/src/modules/repositories/repositories.controller.ts | head -15
```

---

## Current milestone

**See `PROGRESS.md` → Next Steps** for the active task list.

Currently: **Day 6 — Dashboard and polish**.

Milestones completed: Days 1–5 ✅ (Foundation, Auth, GitHub integration, Queue, Claude API)

---

## Rules summary (tl;dr)

1. Load `PROGRESS.md` first
2. Match task to Playbook A–H
3. Read ≤5 files (grep to find them)
4. Edit within playbook scope
5. Run `pnpm type-check` in `<app>` folder
6. Done

**Never:** read lockfiles, full .env, unrelated modules, or assume understanding without docs.
