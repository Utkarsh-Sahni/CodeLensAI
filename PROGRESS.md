# CodeLensAI — Progress Tracker

## Current focus

**Milestone:** Day 5 — Claude integration

- [ ] Fetch PR diff in the worker (via `RepositoriesService.getPullRequestDiff`)
- [ ] Construct the review prompt
- [ ] Call Claude via `@anthropic-ai/sdk`
- [ ] Parse findings and persist `Finding` rows
- [ ] Post review comment on GitHub

**Key files:** `apps/worker/src/review-processor.ts`, `apps/api/src/modules/repositories/repositories.service.ts`, `packages/types/src/index.ts`

**Playbook:** `docs/CLAUDE-STEPS.md` → Playbook H

### Up next (Day 6)

- Show recent reviews in the dashboard
- Finding browser with filtering by severity/category
- Retry failed reviews manually
- Error handling and logging improvements

---

## Completed

### Day 1 — Project Setup ✅

- Monorepo: `apps/web`, `apps/api`, `apps/worker`, `packages/types`, `packages/config`
- Next.js + NestJS + Docker (PostgreSQL 16, Redis 7) + Prisma
- **Commit:** `ddb30de`

### Day 2 — Database + Authentication ✅

- Six models: User, GitHubAccount, Repository, PullRequest, Review, Finding
- GitHub OAuth + session cookie (JWT), tokens encrypted at rest
- Frontend `/login` and `/dashboard`
- ⏳ Real GitHub OAuth credentials not yet verified end-to-end in browser
- **Commits:** `03b1b35`, `929e05d` — details in `docs/day-2-auth.md`

### Day 3 — GitHub Integration ✅

- Repository connect/disconnect + webhook install
- `POST /webhooks/github` with HMAC verification
- PR upsert idempotent on redelivery (opened / synchronize / closed verified)
- **Commit:** `e06a712`

### Day 4 — Review queue and worker ✅

- BullMQ queue with 3 retries, exponential backoff
- Worker concurrency 2, status lifecycle PENDING → IN_PROGRESS → COMPLETED
- **Commit:** `4e9cd20`

---

## Environment setup

```bash
pnpm install
docker compose up -d
cd apps/api && cp .env.example .env && pnpm prisma migrate deploy && pnpm prisma generate
cd ../.. && pnpm dev
```

**apps/api/.env:** see `apps/api/.env.example` (DATABASE_URL, SESSION_SECRET, TOKEN_ENCRYPTION_KEY, GitHub OAuth, ANTHROPIC_API_KEY, PUBLIC_URL for webhooks)

**apps/web/.env.local:** `NEXT_PUBLIC_API_URL=http://localhost:3001`
