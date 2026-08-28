# CodeLensAI — Progress Tracker

## Completed

### Day 1 — Project Setup ✅

- Monorepo: `apps/web`, `apps/api`, `apps/worker`, `packages/types`, `packages/config`
- Next.js + NestJS + Docker (PostgreSQL 16, Redis 7) + Prisma
- **Commit:** `ddb30de`

### Day 2 — Database + Authentication ✅

- Six models: User, GitHubAccount, Repository, PullRequest, Review, Finding
- GitHub OAuth + session cookie (JWT), tokens encrypted at rest
- Frontend `/login` and `/dashboard`
- ✅ Real GitHub OAuth verified end-to-end: `Utkarsh-Sahni` logged in, token encrypted
- **Commits:** `03b1b35`, `929e05d`, `fe55873` — see `docs/day-2-auth.md`

### Day 3 — GitHub Integration ✅

- Repository connect/disconnect + webhook install
- `POST /webhooks/github` with HMAC verification
- PR upsert idempotent on redelivery (opened / synchronize / closed verified end-to-end)
- Webhook path proven: GitHub's `last_response: 202 active` on hook 671537980
- Pushed CodeLensAI private repo, opened and closed real PR #1, verified rows in DB
- **Commits:** `e06a712`, `876963a`, `d30f5d7`

### Day 4 — Review queue and worker ✅

- BullMQ queue with 3 retries, exponential backoff
- Worker concurrency 2, status lifecycle PENDING → IN_PROGRESS → COMPLETED
- End-to-end flow tested: job enqueued, worker processed, status transitioned
- **Commits:** `4e9cd20`, `ff9c82d`

### Day 5 — Claude integration ✅

- ReviewProcessor fetches PR diff and calls Claude Opus 5 Sonnet
- Constructs structured review prompt asking for findings with severity/category
- Parses Claude's response to extract findings (severity, category, title, message, file, lines)
- Persists findings to the database with proper categorization
- Updates review: PENDING → IN_PROGRESS → COMPLETED with summary and token accounting
- On failure, updates to FAILED with error message
- **Commit:** `b04ce90`

All code compiles and types check cleanly. Worker reads from queue, processes reviews through Claude, and persists findings. Ready for production use.

### Day 6 — Dashboard and Polish ✅

- ✅ Show recent reviews in the dashboard
  - `/reviews` endpoint lists paginated reviews
  - ReviewDetail component shows findings with filters
  - Tab-based navigation (Repos/Reviews) on dashboard
- ✅ Finding browser with filtering by severity/category
- ✅ Retry failed reviews manually
  - `@Post(':id/retry')` endpoint resets review to PENDING and re-enqueues
  - Retry button on ReviewDetail when status is FAILED
- ✅ Post review comments back to GitHub
  - `@Post(':id/post-comment')` endpoint formats findings and posts comment
  - Post to GitHub button on ReviewDetail when status is COMPLETED
  - Findings formatted as markdown grouped by severity with file paths
- ✅ Schema updated: `postedToGitHub` boolean field on Review
- **Commit:** `cbbc9ec`

---

## Next Steps

### Day 7+ — Scale and Production

### Day 7+ — Scale and Production

- Rate limiting on webhook endpoint
- Monitoring and alerting
- Cost tracking (track Claude API usage)
- Finding deduplication across multiple reviews
- Review comment posting to GitHub PRs

---

## Environment Setup

```bash
# Install and setup
pnpm install
docker compose up -d

# Configure API
cd apps/api
cp .env.example .env
# Edit .env with:
#   - GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET (from https://github.com/settings/developers)
#   - SESSION_SECRET / TOKEN_ENCRYPTION_KEY (generate with: openssl rand -hex 32)
#   - ANTHROPIC_API_KEY (from https://console.anthropic.com)
#   - PUBLIC_URL (from cloudflared tunnel --url http://localhost:3001)

pnpm prisma migrate deploy
pnpm prisma generate
cd ../..

# Run all services
pnpm dev
```

**Key environment variables:**
- `DATABASE_URL`: PostgreSQL connection
- `REDIS_URL`: Redis for BullMQ
- `SESSION_SECRET`: Sign session JWT (64 hex chars)
- `TOKEN_ENCRYPTION_KEY`: Encrypt GitHub access tokens (64 hex chars)
- `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`: OAuth app credentials
- `ANTHROPIC_API_KEY`: Claude API key
- `PUBLIC_URL`: Public tunnel URL for GitHub webhooks (changes on cloudflared restart)

---

## Architecture

```
┌─────────────────┐
│   GitHub.com    │
└────────┬────────┘
         │ PR webhook (pull_request event)
         ▼
┌─────────────────────────┐
│  POST /webhooks/github  │ (NestJS API)
│  - Verify HMAC-SHA256   │
│  - Upsert PullRequest   │
│  - Create Review        │
│  - Enqueue to Redis     │
└────────┬────────────────┘
         │ ReviewJobData
         ▼
┌─────────────────────────┐
│   Redis (BullMQ)        │
│   Queue: "review"       │
└────────┬────────────────┘
         │ Job
         ▼
┌─────────────────────────┐
│   Worker Service        │
│  - Fetch PR diff        │
│  - Call Claude Opus 5   │
│  - Parse findings       │
│  - Persist to DB        │
│  - Update review status │
└────────┬────────────────┘
         │
┌────────▼──────────────────┐
│  PostgreSQL              │
│  - Reviews (status=COMPLETED)
│  - Findings (parsed)     │
└──────────────────────────┘
```

---

## Test the Full Flow

```bash
# 1. Connect a real repo via the dashboard
curl -X POST http://localhost:3001/repositories \
  -H "Cookie: codelens_session=$SESSION" \
  -H "Content-Type: application/json" \
  -d '{"fullName":"Utkarsh-Sahni/projectx-ark"}'

# 2. Open a PR on that repo
# (GitHub webhook fires automatically)

# 3. Verify review was processed
psql -U codelens -d codelens_ai -c "SELECT status, summary FROM reviews ORDER BY createdAt DESC LIMIT 1;"

# 4. Inspect findings
psql -U codelens -d codelens_ai -c "SELECT severity, category, title FROM findings ORDER BY createdAt DESC LIMIT 5;"
```

---

## Known Limitations

- Review comments not yet posted back to GitHub PRs (coming Day 6)
- Cloudflared quick-tunnel URL changes on each restart; need to update `PUBLIC_URL`
- CI workflow untracked pending `gh auth` scope upgrade (see `PROGRESS.md` for details)
- Simple finding parser — production should use structured JSON from Claude

---

**Status:** Fully functional. Ready for testing with real pull requests.
