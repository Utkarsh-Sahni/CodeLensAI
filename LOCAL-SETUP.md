# CodeLensAI — Local Development Setup

Complete guide to run CodeLensAI with full functionality on your machine.

---

## Prerequisites

- **Node.js** ≥ 18.0.0 (check: `node --version`)
- **pnpm** ≥ 8.0.0 (enable via: `corepack enable pnpm`)
- **Docker Desktop** running (check: `docker ps`)
- **Git** with SSH configured (for private repo operations)

### Setup Docker (macOS)

If Docker isn't on your PATH:

```bash
mkdir -p ~/.local/bin
for b in docker docker-credential-desktop docker-credential-osxkeychain; do
  ln -sf "/Applications/Docker.app/Contents/Resources/bin/$b" ~/.local/bin/$b
done
export PATH="$HOME/.local/bin:$PATH"  # Add to ~/.zshrc or ~/.bashrc
```

---

## Step 1: Install Dependencies

```bash
cd ~/Desktop/CodeLensAI
pnpm install
```

This installs all packages across the monorepo (web, api, worker, types).

---

## Step 2: Start Infrastructure (PostgreSQL + Redis)

```bash
docker compose up -d
docker compose ps
```

Wait until both containers show `healthy`:

```
NAME                COMMAND             STATUS
codelensai-db       postgres            Up 2 minutes (healthy)
codelensai-redis    redis-server        Up 2 minutes (healthy)
```

---

## Step 3: Configure the API `.env`

```bash
cd apps/api
cp .env.example .env
```

Edit `apps/api/.env` and fill in **all required fields**:

### Required: GitHub OAuth

Get credentials from https://github.com/settings/developers:

1. Create a new OAuth App (or use existing)
2. Set **Authorization callback URL** to: `http://localhost:3001/auth/github/callback`
3. Copy `Client ID` and `Client Secret`

```env
GITHUB_CLIENT_ID=your_client_id_here
GITHUB_CLIENT_SECRET=your_client_secret_here
```

### Required: Secrets (generate once, reuse)

Generate two 64-character hex secrets:

```bash
openssl rand -hex 32
openssl rand -hex 32
```

Paste into `.env`:

```env
SESSION_SECRET=<first-hex-32>
TOKEN_ENCRYPTION_KEY=<second-hex-32>
```

### Required: Claude API

Get your API key from https://console.anthropic.com/account/keys:

```env
ANTHROPIC_API_KEY=sk-ant-v7-...your_key_here...
```

### Required: Public URL for Webhooks

Run `cloudflared` to expose localhost to the internet so GitHub can post webhooks:

```bash
# Terminal 1: Keep running
cloudflared tunnel --url http://localhost:3001
# Output: https://xyz-abc-def.trycloudflare.com
```

Copy the URL and add to `.env`:

```env
PUBLIC_URL=https://xyz-abc-def.trycloudflare.com
```

### Optional: Database & Redis URLs

```env
DATABASE_URL=postgresql://codelens:codelens_dev@localhost:5432/codelens_ai
REDIS_URL=redis://localhost:6379
```

### Optional: Frontend API URL

```env
NEXT_PUBLIC_API_URL=http://localhost:3001
```

### Final `.env` example

```env
# GitHub OAuth
GITHUB_CLIENT_ID=Iv1.abc123...
GITHUB_CLIENT_SECRET=abc123...

# Secrets (from openssl rand -hex 32)
SESSION_SECRET=a1b2c3d4e5f6...
TOKEN_ENCRYPTION_KEY=f6e5d4c3b2a1...

# Claude API
ANTHROPIC_API_KEY=sk-ant-v7-...

# Infrastructure
DATABASE_URL=postgresql://codelens:codelens_dev@localhost:5432/codelens_ai
REDIS_URL=redis://localhost:6379

# Public webhook URL (from cloudflared tunnel)
PUBLIC_URL=https://xyz-abc-def.trycloudflare.com

# Frontend
NEXT_PUBLIC_API_URL=http://localhost:3001
```

---

## Step 4: Initialize Database

```bash
cd apps/api
pnpm prisma migrate deploy
pnpm prisma generate
cd ../..
```

This creates the schema and generates Prisma client.

---

## Step 5: Start All Services

In **Terminal 1** (root), run:

```bash
pnpm dev
```

This starts in parallel:
- **Frontend** (Next.js): http://localhost:3000
- **API** (NestJS): http://localhost:3001
- **Worker** (BullMQ processor)

Output should show:

```
[web] ready - started server on 0.0.0.0:3000
[api] NestJS application successfully started on port 3001
[worker] Listening for review jobs...
```

---

## Step 6: Test the Full Flow

### 6.1 Login via GitHub

1. Open http://localhost:3000 in browser
2. Click "Login with GitHub"
3. Authorize the OAuth app
4. Redirected to dashboard

### 6.2 Connect a Repository

1. On dashboard, click "Connect Repository"
2. Enter your repo: `username/repo-name` (must exist on GitHub)
3. Click "Connect"
4. GitHub webhook auto-installed on your repo

**Verify webhook installed:**
- Go to your GitHub repo → Settings → Webhooks
- Should see entry with Payload URL = `https://xyz-abc-def.trycloudflare.com/webhooks/github`

### 6.3 Create a Pull Request

1. Push changes to your connected repo and open a PR
2. GitHub fires webhook → API receives it → Review job enqueued
3. Worker processes: fetches PR diff → calls Claude → parses findings → saves to DB

**Verify in database:**

```bash
psql -U codelens -d codelens_ai -c "SELECT id, status, prNumber FROM reviews ORDER BY createdAt DESC LIMIT 1;"
psql -U codelens -d codelens_ai -c "SELECT severity, category, title FROM findings ORDER BY createdAt DESC LIMIT 5;"
```

### 6.4 View Results on Dashboard

1. Refresh dashboard
2. Recent reviews should appear with status `COMPLETED`
3. Click review to see parsed findings

---

## Verification Checklist

- [ ] `docker compose ps` shows both containers healthy
- [ ] `pnpm dev` starts all 3 services without errors
- [ ] http://localhost:3000 loads (frontend)
- [ ] http://localhost:3001/health returns `{"status":"ok"}` (API)
- [ ] GitHub OAuth login works
- [ ] Repository connect succeeds and webhook appears on GitHub
- [ ] PR opens → webhook fires → review status appears in DB
- [ ] Worker logs show Claude API call and finding parsing
- [ ] Dashboard shows completed review with findings

---

## Troubleshooting

### Port already in use

```bash
# Kill process on port 3000/3001
lsof -ti:3000 | xargs kill -9
lsof -ti:3001 | xargs kill -9
```

### Docker containers unhealthy

```bash
docker compose logs db    # Check PostgreSQL errors
docker compose logs redis # Check Redis errors
docker compose down
docker compose up -d --build
```

### GitHub OAuth callback mismatch

Ensure:
- GitHub OAuth app has **exactly**: `http://localhost:3001/auth/github/callback` (no trailing slash)
- `.env` `PUBLIC_URL` does NOT have `/auth/github/callback` (just the base URL)
- Reload OAuth app page in GitHub settings if you changed it

### Webhook not firing

```bash
# Verify tunnel is running and URL is in .env
cloudflared tunnel --url http://localhost:3001
# Copy URL and update PUBLIC_URL in .env and GitHub OAuth app callback URL
```

### Database migration failed

```bash
cd apps/api
pnpm prisma migrate reset  # ⚠️ Wipes database
pnpm prisma migrate deploy
pnpm prisma generate
```

### Worker not processing jobs

Check Redis connection:

```bash
redis-cli ping  # Should return PONG
redis-cli keys "*"  # Should see review queue keys
```

Check worker logs:

```bash
pnpm dev  # Restart and watch [worker] output
```

### Claude API errors

```bash
# Test your API key
curl -H "Authorization: Bearer $ANTHROPIC_API_KEY" \
  https://api.anthropic.com/v1/messages
```

---

## Development Commands

```bash
# Type check all packages
pnpm type-check

# Format code
pnpm format

# Lint all packages
pnpm lint

# Build for production
pnpm build

# Run tests
pnpm test

# Database commands (from apps/api)
cd apps/api
pnpm prisma studio      # GUI database viewer
pnpm prisma migrate dev --name <name>  # Create migration
pnpm prisma validate    # Validate schema
```

---

## Architecture Diagram

```
┌──────────────────────────────────────────┐
│          http://localhost:3000           │
│          Next.js Frontend (web)          │
│    - Login with GitHub OAuth             │
│    - Dashboard (repos, reviews)          │
│    - Finding browser                     │
└────────────────┬─────────────────────────┘
                 │ credentials: 'include'
┌────────────────▼─────────────────────────┐
│        http://localhost:3001             │
│          NestJS API (api)                │
│    - Auth (OAuth, sessions)              │
│    - Repositories (connect/disconnect)   │
│    - Webhooks (GitHub PR events)         │
│    - Reviews (queue enqueue)             │
└────────────┬────────────────────────────┘
             │ ReviewJobData
┌────────────▼────────────────────────────┐
│      Redis Queue (localhost:6379)       │
│      Queue: "review"                    │
└────────────┬────────────────────────────┘
             │ Job
┌────────────▼────────────────────────────┐
│      Worker (Node.js + BullMQ)          │
│    - Fetch PR diff from GitHub API      │
│    - Call Claude Opus 5 API             │
│    - Parse findings                     │
│    - Persist to PostgreSQL              │
└────────────┬────────────────────────────┘
             │
┌────────────▼────────────────────────────┐
│    PostgreSQL (localhost:5432)          │
│    - Users, Repos, PRs, Reviews, Findings
└─────────────────────────────────────────┘

External:
┌─────────────────────────────────────────┐
│        GitHub.com + API                 │
│    - OAuth login redirect               │
│    - Webhook: PR opened/closed/sync     │
│    - PR diff API calls                  │
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│      Claude API (Anthropic)             │
│    - Review prompt → findings           │
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│    Cloudflare Tunnel (public URL)       │
│    - Exposes localhost:3001 → GitHub    │
└─────────────────────────────────────────┘
```

---

## Next Steps

- **Day 6 features:** Dashboard review listing, finding browser with filters, retry endpoint
- **Production:** Deploy to Render/Vercel (frontend + API) and Heroku/Railway (worker)
- **Scale:** Add rate limiting, monitoring, cost tracking

See [`PROGRESS.md`](./PROGRESS.md) for current milestone.
