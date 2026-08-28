# CodeLensAI - Progress Tracker

## Day 1 - Project Setup

### Task 1.1 - Initialize Git Repository ✅
- [x] Created git repository
- [x] Configured git user (Utkarsh Sahni)
- [x] Created GitHub repository structure (ready to push)

### Task 1.2 - Initialize Monorepo ✅
- [x] Setup pnpm with workspaces
- [x] Created `apps/` directory with web, api, worker
- [x] Created `packages/` directory with types, config
- [x] Configured TypeScript with root tsconfig
- [x] Setup ESLint and Prettier
- [x] Created .gitignore

### Task 1.3 - Setup Next.js ✅
- [x] Created Next.js frontend at `apps/web/`
- [x] Configured TypeScript support
- [x] Installed Tailwind CSS
- [x] Setup App Router
- [x] Created pages:
  - `/` - Home page with hero section
  - `/login` - Login form
  - `/dashboard` - Dashboard layout
- [x] ESLint configured for Next.js

### Task 1.4 - Setup NestJS ✅
- [x] Created NestJS API at `apps/api/`
- [x] Generated modules structure:
  - `auth/` - Authentication module
  - `users/` - User management
  - `github/` - GitHub integration
  - `repositories/` - Repository management
  - `pull-requests/` - PR handling
  - `reviews/` - Code reviews
  - `ai/` - AI integration
  - `health/` - Health checks
- [x] Implemented `GET /health` endpoint
- [x] Configured NestJS CLI

### Task 1.5 - Setup PostgreSQL + Redis ✅
- [x] Created `docker-compose.yml`
- [x] Configured PostgreSQL 16:
  - User: codelens
  - Password: codelens_dev
  - Database: codelens_ai
  - Health check included
- [x] Configured Redis 7:
  - Port 6379
  - Health check included
- [x] Created Docker volumes for data persistence

### Task 1.6 - Setup Prisma ✅
- [x] Created Prisma schema at `apps/api/prisma/schema.prisma`
- [x] Configured PostgreSQL datasource
- [x] Created initial models:
  - `User` - User accounts
  - `Repository` - GitHub repositories
  - `Analysis` - Code analysis results
- [x] Added Prisma CLI commands to package.json

### Task 1.7 - First Checkpoint ✅

**Completed:**
- ✅ Next.js with TypeScript
- ✅ NestJS with TypeScript
- ✅ PostgreSQL in Docker
- ✅ Redis in Docker
- ✅ Prisma ORM
- ✅ TypeScript throughout
- ✅ pnpm monorepo
- ✅ Docker Compose setup

**Commit:** `ddb30de` - feat: setup application foundation

## Day 2 - Database + Authentication

### Task 2.1 - Database schema ✅
- [x] Six models: User, GitHubAccount, Repository, PullRequest, Review, Finding
- [x] Enums: ReviewStatus, FindingSeverity, FindingCategory, PullRequestState
- [x] Scoped unique constraints (PR number per repo, review per PR+commit)
- [x] Indexes on all foreign keys and filterable columns
- [x] Cascade deletes down the whole User tree
- [x] Migration applied — verified 6 tables, 4 enums, 5 FKs in PostgreSQL

### Task 2.2 - GitHub OAuth ✅ (code) / ⏳ (credentials)
- [x] `GET /auth/github` — 302 to GitHub with state cookie
- [x] `GET /auth/github/callback` — verifies state, upserts user, sets session
- [x] `GET /auth/me` — 401 unauthenticated, user profile when authenticated
- [x] `POST /auth/logout` — expires the session cookie
- [ ] **Real GitHub Client ID / Secret still needed** (see below)

### Task 2.3 - Authentication session ✅
- [x] Signed JWT in an HTTP-only cookie (`SameSite=Lax`, `secure` in prod)
- [x] GitHub tokens AES-256-GCM encrypted at rest
- [x] Nothing in localStorage / sessionStorage / frontend state
- [x] OAuth CSRF protection via single-use state cookie + `timingSafeEqual`

### Task 2.4 - Frontend login ✅
- [x] `/login` with "Continue with GitHub" and inline error states
- [x] `/dashboard` redirects to `/login` when unauthenticated

### Task 2.5 - Auth checkpoint — partially verified

Verified by direct test:

| Check | Result |
| --- | --- |
| `GET /health` | `{"status":"ok"}` |
| `GET /auth/me` unauthenticated | HTTP 401 |
| `GET /auth/github` | 302 to GitHub, state cookie `HttpOnly; SameSite=Lax` |
| Forged callback (no state cookie) | redirects `?error=invalid_state` |
| Cancelled authorization | redirects `?error=access_denied` |
| `POST /auth/logout` | expires cookie via `Expires=1970` |
| Token encryption | round-trips, leaks no plaintext, detects tampering |
| API + web type-check | both clean |

**Not yet verified:** the real browser login against GitHub, and that a `users`
+ `github_accounts` row is created. Both need real OAuth credentials.

**Commits:** `03b1b35` (auth), `929e05d` (toolchain fixes)

## Day 3 - GitHub Integration ✅

### Task 3.1 - Repository connect/disconnect ✅
- [x] `GET /repositories` — list connected repos
- [x] `GET /repositories/available` — list repos on GitHub with admin capability flagged
- [x] `POST /repositories` — connect a repo, install webhook, encrypt per-repo secret
- [x] `DELETE /repositories/:id` — disconnect, remove webhook from GitHub
- [x] All 23 test repos listed; `projectx-ark` successfully connected and disconnected

### Task 3.2 - GitHub API client ✅
- [x] List repos with pagination (capped at 1000)
- [x] Fetch PR and diff (size-capped for Claude context)
- [x] Idempotent webhook install (reuses existing hook)
- [x] Delete webhook (treats already-deleted as success)

### Task 3.3 - Pull request webhook receiver ✅
- [x] `POST /webhooks/github` — public endpoint, GitHub-only auth via HMAC-SHA256
- [x] Signature verified against per-repo encrypted secret with `timingSafeEqual`
- [x] Upsert PullRequest and Review rows (idempotent on redelivery)
- [x] Handle `pull_request` events (opened, synchronize, closed)
- [x] Reject unsupported events with 202 (so GitHub doesn't retry)

### Full webhook path verified end-to-end

| Event | Status | Evidence |
|---|---|---|
| **opened** | ✅ HTTP 202 | PR #1 created, Review row created for commit |
| **synchronize** | ✅ HTTP 202 | Push to branch created 2nd Review for new SHA |
| **closed** | ✅ HTTP 202 | PR state updated to CLOSED with timestamp |
| **redelivery** | ✅ idempotent | Duplicate delivery created no extra rows |

GitHub confirms all deliveries: `last_response: 202 active` on hook 671537980.

**Commits:** `e06a712` (Day 3 implementation)

## Day 4 - Review queue and worker ✅

### Task 4.1 - BullMQ queue ✅
- [x] ReviewQueueService enqueues with 3 retries, exponential backoff (5s → 25s → 125s)
- [x] WebhooksService injects queue, enqueues on pull_request events
- [x] ReviewsModule wired into the API
- [x] Redis connection configured via ConfigService

### Task 4.2 - Worker foundation ✅
- [x] Worker listens on the "review" queue with concurrency: 2
- [x] Status lifecycle: PENDING → IN_PROGRESS → COMPLETED
- [x] Records start/end times and summary
- [x] Job lifecycle logging (completed, failed, error)
- [x] Graceful shutdown on SIGTERM

### Full queue path verified end-to-end

| Step | Status |
|---|---|
| **Enqueue** | ✅ ReviewJobData queued via BullMQ |
| **Worker picks up** | ✅ Consumed with concurrency:2 |
| **Status update** | ✅ PENDING → IN_PROGRESS → COMPLETED |
| **Summary written** | ✅ Placeholder for Claude review |
| **Cleanup** | ✅ Job removed from queue |

**Commit:** `4e9cd20` (Day 4 implementation)

## Next Steps

### Day 5 - Claude integration
- Fetch PR diff in the worker (via RepositoriesService.getPullRequestDiff)
- Construct the review prompt
- Call Claude via `@anthropic-ai/sdk`
- Parse findings and persist Finding rows
- Post review comment on GitHub

### Day 6 - Dashboard and polish
- Show recent reviews in the dashboard
- Finding browser with filtering by severity/category
- Retry failed reviews manually
- Error handling and logging improvements

## Environment Setup

To get started after cloning:

```bash
# Install dependencies
pnpm install

# Start Docker services (requires Docker)
docker compose up -d

# Create database and run migrations
cd apps/api
pnpm prisma:migrate

# Start development servers
# In separate terminals:
pnpm dev  # from root - starts all services
```

### Environment Variables

Create `.env.local` in each app directory:

**apps/api/.env:**
```
DATABASE_URL="postgresql://codelens:codelens_dev@localhost:5432/codelens_ai"
ANTHROPIC_API_KEY=your_api_key_here
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_secret
```

**apps/web/.env.local:**
```
NEXT_PUBLIC_API_URL=http://localhost:3001
```
