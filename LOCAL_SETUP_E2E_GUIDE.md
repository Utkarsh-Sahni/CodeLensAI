# Local Setup & End-to-End Testing Guide

Complete walkthrough to run CodeLensAI locally and test all components.

---

## Part 1: Initial Setup (One-time)

### Step 1: Prerequisites

Verify you have:

```bash
# Check Node.js
node --version
# Expected: v18+ (we tested with v24.20.2)

# Check npm/pnpm
pnpm --version
# Expected: v8+

# Check Docker (for local PostgreSQL + Redis)
docker --version
docker-compose --version
```

If missing, install from:
- Node.js: https://nodejs.org/ (LTS recommended)
- Docker Desktop: https://www.docker.com/products/docker-desktop

---

### Step 2: Install Dependencies

```bash
# Navigate to project root
cd /Users/utkarsh/Desktop/CodeLensAI

# Install all dependencies
pnpm install

# Expected output:
# ✔ Resolved 1200+ packages
# ✔ Installed all deps
```

**Troubleshooting**:
```bash
# If pnpm install fails:

# Clear cache and retry
pnpm store prune
pnpm install

# Or use specific version
npm install -g pnpm@11.24.0
pnpm install
```

---

### Step 3: Setup Environment Variables

```bash
# Copy example env file
cd apps/api
cp .env.example .env

# Edit .env with your values
nano .env

# Minimum required:
DATABASE_URL=postgresql://codelens:dev-password@localhost:5432/codelens_dev
REDIS_URL=redis://localhost:6379
PORT=8080
JWT_SECRET=dev-secret-key-change-in-production

# Optional (for full features):
GITHUB_CLIENT_ID=your_github_oauth_id
GITHUB_CLIENT_SECRET=your_github_oauth_secret
ANTHROPIC_API_KEY=your_anthropic_api_key
```

**Get GitHub OAuth credentials**:
1. Go to GitHub Settings → Developer settings → OAuth Apps
2. Create new OAuth App
3. Set redirect URI to `http://localhost:8080/auth/github/callback`
4. Copy Client ID and Secret to `.env`

---

### Step 4: Start Database & Cache

```bash
# Terminal 1 - Start PostgreSQL + Redis + other services
docker-compose up -d postgres redis

# Verify they're running
docker-compose ps

# Expected output:
# NAME              STATUS
# codelens-postgres Up (healthy)
# codelens-redis    Up (healthy)
```

**Verify database connectivity**:
```bash
# Check PostgreSQL is accessible
psql postgresql://codelens:dev-password@localhost:5432/codelens_dev -c "SELECT 1"
# Expected: 1

# Check Redis is accessible
redis-cli ping
# Expected: PONG
```

---

### Step 5: Initialize Database Schema

```bash
# Terminal 1 (same as docker-compose up)
cd apps/api

# Create database and run migrations
pnpm prisma migrate dev

# Expected prompts:
# ✔ Enter migration name: initial_setup
# ✔ Your database is now in sync
# ✔ Generated Prisma Client
```

**What this does**:
- Creates tables (users, repositories, pull_requests, reviews, etc.)
- Creates pgvector extension for RAG embeddings
- Generates Prisma client types

**Verify schema created**:
```bash
psql postgresql://codelens:dev-password@localhost:5432/codelens_dev -c "\dt"
# Should list: users, repositories, pull_requests, reviews, findings, repository_documents, document_chunks
```

---

## Part 2: Start Services

### Step 6: Start API Server

```bash
# Terminal 2 - Start API
cd /Users/utkarsh/Desktop/CodeLensAI
pnpm dev:api

# Expected output (after ~10 seconds):
# [Nest] 12345 - 09/21/2026, 7:04:25 PM LOG [NestFactory] Starting Nest application...
# [Nest] 12345 - 09/21/2026, 7:04:25 PM LOG [NestApplication] Nest application successfully started
# API running on http://localhost:8080
```

**Verify API is running**:
```bash
# Terminal 3 - Test health endpoint
curl -s http://localhost:8080/health | jq .

# Expected:
# {
#   "status": "ok",
#   "database": "connected"
# }
```

---

### Step 7: Start Worker (Optional - for async jobs)

```bash
# Terminal 4 - Start Worker
cd /Users/utkarsh/Desktop/CodeLensAI
pnpm dev:worker

# Expected output:
# [Worker] Listening for jobs on queue: reviews
# [Worker] Listening for jobs on queue: ingestion
```

**Note**: Worker processes async jobs. Not essential for basic testing but needed for full features.

---

### Step 8: Start Web Frontend (Optional)

```bash
# Terminal 5 - Start Web
cd /Users/utkarsh/Desktop/CodeLensAI
pnpm dev:web

# Expected output:
# ▲ Next.js 15.x
# - Local:        http://localhost:3000
# - Environments: .env.local

# Open browser: http://localhost:3000
```

---

## Part 3: Test End-to-End

### Test 3.1: Health Checks (Basic)

**What**: Verify all services are running

```bash
# API Health
curl -s http://localhost:8080/health | jq .

# Expected:
{
  "status": "ok",
  "database": "connected",
  "redis": "connected"
}
```

**Status**: ✅ Services are up

---

### Test 3.2: Authentication (If GITHUB_CLIENT_ID set)

**What**: Test GitHub OAuth flow

**Option A: Via cURL**
```bash
# 1. Get GitHub login URL
curl -s http://localhost:8080/auth/github | jq .

# Expected:
# {
#   "redirectUrl": "https://github.com/login/oauth/authorize?client_id=xxx&redirect_uri=http://localhost:8080/auth/github/callback"
# }

# 2. Follow the URL in browser → authorize → gets redirected to callback with code
# 3. Callback exchanges code for token and creates session
```

**Option B: Via Web UI**
```bash
# 1. Open http://localhost:3000
# 2. Click "Login with GitHub"
# 3. Authorize access
# 4. Should redirect to dashboard
```

**Status**: ✅ Auth flow working

---

### Test 3.3: Create a Repository

**What**: Add a test repository to CodeLensAI

```bash
# Get list of available repos (if authenticated)
curl -s http://localhost:8080/repositories/available \
  -H "Authorization: Bearer YOUR_TOKEN" | jq .

# Expected: List of your GitHub repositories

# Connect a repository
curl -X POST http://localhost:8080/repositories \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "githubRepoId": "your-repo-id",
    "fullName": "owner/repo-name"
  }' | jq .
```

**Or via Web UI**:
1. Go to http://localhost:3000/dashboard
2. Click "Connect Repository"
3. Select your test repo
4. Click "Connect"

**Status**: ✅ Repository added to database

---

### Test 3.4: Ingestion Pipeline (RAG Setup)

**What**: Index code from your repository for RAG

```bash
# Start ingestion
curl -X POST http://localhost:8080/api/repositories/REPO_ID/ingestion/start \
  -H "Authorization: Bearer YOUR_TOKEN"

# Expected:
# {
#   "status": "IN_PROGRESS",
#   "filesProcessed": 0,
#   "totalFiles": 150
# }

# Monitor progress
curl http://localhost:8080/api/repositories/REPO_ID/ingestion/status \
  -H "Authorization: Bearer YOUR_TOKEN" | jq .

# This will:
# 1. Clone repository
# 2. Parse all files
# 3. Create code chunks
# 4. Generate embeddings
# 5. Store vectors in pgvector database
```

**Expected time**: 2-5 minutes for medium repos

**Check in database**:
```bash
psql postgresql://codelens:dev-password@localhost:5432/codelens_dev -c \
  "SELECT COUNT(*) FROM document_chunks;"
# Should show: 1000+ chunks for typical repo
```

**Status**: ✅ Code indexed for RAG

---

### Test 3.5: Webhook Simulation (PR Review Trigger)

**What**: Simulate a GitHub webhook to trigger code review

```bash
# Create a test PR payload
cat > /tmp/pr_payload.json << 'EOF'
{
  "action": "opened",
  "pull_request": {
    "number": 1,
    "title": "Test PR",
    "body": "Testing code review",
    "head": {
      "sha": "abc123def456",
      "ref": "feature/test"
    },
    "base": {
      "sha": "main123main456",
      "ref": "main"
    },
    "changed_files": 2,
    "additions": 50,
    "deletions": 10,
    "user": {
      "login": "test-user"
    }
  },
  "repository": {
    "id": YOUR_REPO_ID,
    "name": "repo-name",
    "full_name": "owner/repo-name"
  }
}
EOF

# Send webhook
curl -X POST http://localhost:8080/webhooks/github \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: pull_request" \
  -H "X-Hub-Signature-256: sha256=test" \
  -d @/tmp/pr_payload.json
```

**Expected response**:
```json
{
  "status": "queued",
  "jobId": "job-xxx-xxx-xxx"
}
```

**Status**: ✅ Review job queued

---

### Test 3.6: Monitor Review Processing

**What**: Watch the review job complete

```bash
# Check review status (from API)
curl http://localhost:8080/reviews?repositoryId=REPO_ID \
  -H "Authorization: Bearer YOUR_TOKEN" | jq '.reviews[0]'

# Expected initial status: PENDING
# After 30-60 seconds: COMPLETED

# Get findings from completed review
curl http://localhost:8080/reviews/REVIEW_ID/findings \
  -H "Authorization: Bearer YOUR_TOKEN" | jq .

# Expected: List of findings like:
# [
#   {
#     "severity": "HIGH",
#     "category": "SECURITY",
#     "title": "SQL Injection Risk",
#     "message": "User input not properly sanitized",
#     "filePath": "src/db.ts",
#     "startLine": 45,
#     "endLine": 48
#   }
# ]
```

**In Worker terminal**, you should see:
```
[REVIEW-PROCESSOR] Processing PR review: PR#1
[RETRIEVAL] Analyzing PR with 2 changed files
[RETRIEVAL] Retrieved 10 relevant chunks
[RAG-PROMPT] Building enhanced prompt
[CLAUDE] Calling API with context
[FINDINGS] Stored 5 findings
```

**Status**: ✅ AI review complete

---

### Test 3.7: RAG Quality Evaluation

**What**: Test the RAG evaluation framework to measure retrieval quality

```bash
# Run evaluation on a repository
curl -X POST http://localhost:8080/rag/eval/run/REPO_ID \
  -H "Authorization: Bearer YOUR_TOKEN" | jq .

# Expected:
# {
#   "testCases": 5,
#   "precision": 0.76,
#   "recall": 0.81,
#   "f1Score": 0.785,
#   "qualityScore": 75,
#   "avgRetrievalTime": "145ms"
# }
```

**Metrics explained**:
- **Precision**: 76% of retrieved chunks were relevant
- **Recall**: 81% of relevant code was retrieved
- **F1 Score**: Balanced measure of both
- **Quality Score**: 0-100 overall quality (75 is "good")

**Status**: ✅ RAG system quality verified

---

## Part 4: Full End-to-End Flow (If ANTHROPIC_API_KEY set)

### Complete Test: Real PR Review

**Prerequisite**: Set `ANTHROPIC_API_KEY` in `.env`

```bash
# 1. API is running (Terminal 2)
# 2. Worker is running (Terminal 4)
# 3. Database initialized (Step 5)
# 4. Repository ingested (Test 3.4)
```

**Run complete flow**:

```bash
# 1. Send webhook with your actual PR changes
curl -X POST http://localhost:8080/webhooks/github \
  -H "Content-Type: application/json" \
  -d @/tmp/pr_payload.json

# 2. Monitor in Worker terminal
# Watch logs show:
# - Retrieve context from pgvector
# - Format enhanced prompt
# - Call Claude API
# - Parse findings
# - Store results

# 3. Check results in API
curl http://localhost:8080/reviews/REVIEW_ID/findings

# 4. Verify findings are accurate
# - Check line numbers match your PR
# - Check severity levels are reasonable
# - Check no hallucinations
```

**Expected output**: 
- 3-8 findings per PR
- Mix of security, performance, style issues
- Accurate line references
- Clear explanations

**Status**: ✅ End-to-end review complete

---

## Part 5: Troubleshooting

### Problem: API won't start

```bash
# Check if port 8080 is in use
lsof -i :8080

# Kill existing process
kill -9 <PID>

# Check PostgreSQL connection
psql postgresql://codelens:dev-password@localhost:5432/codelens_dev -c "SELECT 1"

# If fails, restart Docker
docker-compose restart postgres
```

---

### Problem: "Cannot find module" errors

```bash
# Regenerate Prisma client
cd apps/api
pnpm prisma:generate

# Clear build and rebuild
rm -rf dist node_modules/.pnpm
pnpm install
pnpm build
```

---

### Problem: Worker not processing jobs

```bash
# Check Redis connection
redis-cli ping
# Expected: PONG

# Check job queue
redis-cli LLEN bull:reviews:jobs
# Should show pending jobs

# Restart worker
# Kill Terminal 4 and restart pnpm dev:worker
```

---

### Problem: Database migrations failed

```bash
# Reset database (WARNING: Deletes all data)
cd apps/api
pnpm prisma migrate reset

# Answer "y" to drop database
# Runs all migrations fresh
```

---

## Part 6: Quick Reference Commands

### Monitoring

```bash
# Watch API logs
tail -f /tmp/api.log

# Watch Worker logs  
tail -f /tmp/worker.log

# Monitor database
psql postgresql://codelens:dev-password@localhost:5432/codelens_dev
> SELECT * FROM reviews ORDER BY created_at DESC LIMIT 5;
> SELECT COUNT(*) FROM document_chunks;

# Monitor Redis
redis-cli monitor

# Monitor Docker
docker-compose logs -f api
```

---

### Database Queries

```bash
# Count indexed code chunks
SELECT COUNT(*) FROM document_chunks;

# List recent reviews
SELECT id, status, created_at FROM reviews ORDER BY created_at DESC;

# Check repository status
SELECT full_name, ingestion_status, chunks_created FROM repositories;

# List all findings from latest review
SELECT severity, category, title FROM findings 
WHERE review_id = 'REVIEW_ID' 
ORDER BY severity DESC;
```

---

### Testing APIs

```bash
# Test health
curl http://localhost:8080/health

# List repositories (requires auth)
curl http://localhost:8080/repositories \
  -H "Authorization: Bearer TOKEN"

# Get specific review
curl http://localhost:8080/reviews/REVIEW_ID \
  -H "Authorization: Bearer TOKEN"

# Post to GitHub webhook
curl -X POST http://localhost:8080/webhooks/github \
  -H "Content-Type: application/json" \
  -d '{...}'

# Search similar code (RAG)
curl -X POST http://localhost:8080/api/search/similar \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{
    "query": "async function handle request",
    "repositoryId": "REPO_ID"
  }'
```

---

## Part 7: Cleanup

When done testing:

```bash
# Stop all services (graceful)
docker-compose down

# Stop only API/Worker
# Kill Terminal 2 and Terminal 4 (Ctrl+C)

# Cleanup database (WARNING: Deletes all data)
docker-compose down -v

# Full cleanup (including node_modules)
rm -rf node_modules dist
pnpm install
```

---

## Summary

You now have:

✅ Local development environment  
✅ PostgreSQL with pgvector  
✅ Redis queue  
✅ NestJS API server  
✅ BullMQ worker  
✅ RAG embedding pipeline  
✅ Claude integration  
✅ Full E2E testing flow  

**Next Steps**:
1. Set environment variables (GitHub OAuth, Anthropic API)
2. Run through tests
3. Modify code and verify changes work
4. Deploy to Docker when ready

---

**Questions?** Check these files:
- DEVSERVER_AND_DOCKER_GUIDE.md
- DOCKER_BUILD_FIXES.md  
- E2E_TESTING_GUIDE.md
- START_HERE.md
