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

## Next Steps

### Finish Day 2 — needs you
Create a GitHub OAuth App at https://github.com/settings/developers:
- Homepage URL: `http://localhost:3000`
- Callback URL: `http://localhost:3001/auth/github/callback`

Then replace the two `PLACEHOLDER_REPLACE_ME` values in `apps/api/.env` and
walk the browser flow. See [docs/day-2-auth.md](docs/day-2-auth.md).

### Day 3 - GitHub Integration
- GitHub API client using the decrypted access token
- Repository listing and connect/disconnect
- Webhook receiver for pull_request events

### Day 4 - Review pipeline
- BullMQ queue wiring between API and worker
- Diff fetching and prompt construction

### Day 5 - Claude integration
- Analysis job processing
- Finding extraction and persistence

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
