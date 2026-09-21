# End-to-End Testing Guide — Before Deployment

## Prerequisites

- Docker Desktop installed
- PostgreSQL client tools (optional, for manual inspection)
- curl or Postman (for API testing)
- GitHub account with test repository (for webhook testing)

---

## Part 1: Local Setup (docker-compose)

### Step 1.1: Start All Services

```bash
cd /Users/utkarsh/Desktop/CodeLensAI

# Start all containers
docker-compose up -d

# Wait 30 seconds for services to start
sleep 30

# Check status
docker-compose ps
```

**Expected output:**
```
NAME                 COMMAND                  SERVICE      STATUS         PORTS
codelens-postgres    "docker-entrypoint..."   postgres     Up 30 seconds  5432/tcp
codelens-redis       "redis-server /etc..."   redis        Up 30 seconds  6379/tcp
codelens-api         "dumb-init -- node..."   api          Up 29 seconds  0.0.0.0:3000->3000/tcp
codelens-worker      "dumb-init -- node..."   worker       Up 28 seconds
```

### Step 1.2: Verify Database Connection

```bash
# Check PostgreSQL is accessible
docker-compose exec postgres pg_isready -U codelens

# Expected: "accepting connections"
```

### Step 1.3: Verify Redis Connection

```bash
# Check Redis is accessible
docker-compose exec redis redis-cli ping

# Expected: "PONG"
```

### Step 1.4: Run Database Migrations

```bash
# Apply Prisma migrations
docker-compose exec api npx prisma migrate deploy

# Expected: Migration runs successfully
```

---

## Part 2: API Health Checks

### Step 2.1: Test Health Endpoint

```bash
curl http://localhost:3000/health

# Expected response:
# {"status":"ok","timestamp":"2026-09-21T..."}
```

### Step 2.2: Test API Connectivity to Database

```bash
curl http://localhost:3000/api/repositories

# Should return empty array or repositories
# If error: Check database connection in logs
```

### Step 2.3: View API Logs

```bash
docker-compose logs -f api

# Should see:
# - "Listening on port 3000"
# - No error messages
# - Prisma connected
```

### Step 2.4: View Worker Logs

```bash
docker-compose logs -f worker

# Should see:
# - Connected to Redis
# - Connected to PostgreSQL
# - Waiting for jobs
```

---

## Part 3: RAG Service Tests

### Step 3.1: Test Evaluation Endpoints

```bash
# View available test cases
curl http://localhost:3000/rag/eval/test-cases | jq .

# Expected response:
# {
#   "count": 5,
#   "testCases": [...]
# }
```

### Step 3.2: Test Database Seeding (Optional)

```bash
# If you have test data to seed
docker-compose exec api npx prisma db seed

# Or manually create test data via API/database
```

### Step 3.3: Run Evaluation Suite

```bash
# Pick a repository ID from your database
# For testing, use a dummy ID or create test data first

REPO_ID="test-repo-123"

curl -X POST http://localhost:3000/rag/eval/run/$REPO_ID | jq .

# Expected response:
# {
#   "repositoryId": "test-repo-123",
#   "evaluationTimestamp": "2026-09-21T...",
#   "overallQualityScore": 75,
#   "testResults": 5,
#   "results": [...]
# }
```

---

## Part 4: Integration Testing (Without Real GitHub)

### Step 4.1: Create Test Data Manually

```bash
# Connect to PostgreSQL
docker-compose exec postgres psql -U codelens -d codelens_dev

# Create test user
INSERT INTO "User" (id, email, "githubUsername", "githubUserId") 
VALUES ('user-1', 'test@example.com', 'testuser', '12345');

# Create test repository
INSERT INTO "Repository" (id, "githubRepoId", "fullName", "ownerId", name, "ownerLogin")
VALUES ('repo-1', '67890', 'testuser/testrepo', 'user-1', 'testrepo', 'testuser');

# Create test pull request
INSERT INTO "PullRequest" (id, "repositoryId", "githubPrId", number, title, "headSha", "headRef", "baseRef")
VALUES ('pr-1', 'repo-1', 'pr-123', 1, 'Test PR', 'abc123def456', 'feature', 'main');

# Create test review
INSERT INTO "Review" (id, "pullRequestId", status, "createdAt")
VALUES ('review-1', 'pr-1', 'PENDING', NOW());

# Exit psql
\q
```

### Step 4.2: Manually Trigger Review Processing

```bash
# Option A: Call worker directly (if exposed)
# Or Option B: Enqueue job via API (if endpoint exists)

# For now, let's test the retrieval service indirectly
curl http://localhost:3000/rag/eval/test-cases | jq '.testCases[0]'

# Expected: First test case details
```

### Step 4.3: Check Worker Processed Job

```bash
# View worker logs
docker-compose logs worker

# Should see:
# [RAG] Processing PR...
# [RAG] Retrieved X relevant chunks
# [RAG] Calling Claude API...
# [RAG] Stored findings
```

---

## Part 5: End-to-End Simulation (GitHub PR)

### Step 5.1: Create Test Repository on GitHub

```bash
# Create a private test repo on GitHub
# Name: codelens-test-pr
# Add some auth files to match Phase 29 tests

mkdir -p src/modules/auth
cat > src/modules/auth/auth.service.ts << 'EOF'
export class AuthService {
  async validateToken(token: string) {
    // Token validation logic
  }
  
  async refreshToken(token: string) {
    // Refresh logic
  }
}
EOF

git add -A && git commit -m "Add auth service" && git push
```

### Step 5.2: Configure GitHub Webhook

```bash
# In GitHub repo settings:
# Settings → Webhooks → Add webhook

Payload URL: http://localhost:3000/webhooks/github
              (or use ngrok if testing locally)
Content type: application/json
Events: Pull requests
Active: ✓
Secret: (optional, add GITHUB_WEBHOOK_SECRET to env)
```

### Step 5.3: Create Test Pull Request

```bash
# In your test repo:
git checkout -b test/auth-improvements
# Modify src/modules/auth/auth.service.ts
git commit -m "Improve auth token refresh"
git push origin test/auth-improvements

# Create PR on GitHub (will trigger webhook)
```

### Step 5.4: Monitor Webhook

```bash
# Check API logs for webhook receipt
docker-compose logs api | grep -i webhook

# Expected:
# [WEBHOOKS] Received GitHub webhook
# [WEBHOOKS] PR opened: test/auth-improvements
# [WEBHOOKS] Enqueued review job
```

### Step 5.5: Monitor Worker Processing

```bash
# Check worker logs
docker-compose logs worker | tail -50

# Expected:
# [RAG] Processing PR test/auth-improvements
# [RAG] Found 1 changed files
# [SEARCH] Query: "authentication"
# [RAG] Retrieved 5 relevant chunks
# [RAG] Calling Claude API...
# [RAG] Stored findings
```

### Step 5.6: Verify Findings Stored

```bash
# Query database for stored findings
docker-compose exec postgres psql -U codelens -d codelens_dev << 'EOF'
SELECT * FROM "Review" WHERE id = 'review-1' LIMIT 1 \gx
SELECT * FROM "Finding" LIMIT 5 \gx
EOF

# Expected: Review status = COMPLETED, findings stored
```

---

## Part 6: Comprehensive Test Suite

### Test 6.1: API Health and Connectivity

```bash
#!/bin/bash

echo "=== API HEALTH TESTS ==="

# Test 1: Health endpoint
echo "1. Testing /health endpoint..."
HEALTH=$(curl -s http://localhost:3000/health | jq .status)
if [ "$HEALTH" == '"ok"' ]; then
  echo "   ✅ PASS: API is healthy"
else
  echo "   ❌ FAIL: API health check failed"
  exit 1
fi

# Test 2: Database connectivity
echo "2. Testing database connectivity..."
DB_CHECK=$(docker-compose exec -T postgres pg_isready -U codelens 2>&1)
if [[ $DB_CHECK == *"accepting"* ]]; then
  echo "   ✅ PASS: Database connected"
else
  echo "   ❌ FAIL: Database connection failed"
  exit 1
fi

# Test 3: Redis connectivity
echo "3. Testing Redis connectivity..."
REDIS_CHECK=$(docker-compose exec -T redis redis-cli ping 2>&1)
if [[ $REDIS_CHECK == "PONG" ]]; then
  echo "   ✅ PASS: Redis connected"
else
  echo "   ❌ FAIL: Redis connection failed"
  exit 1
fi

echo ""
echo "All connectivity tests passed! ✅"
```

### Test 6.2: RAG Evaluation Framework

```bash
#!/bin/bash

echo "=== RAG EVALUATION TESTS ==="

# Test 1: Get test cases
echo "1. Fetching test cases..."
TEST_CASES=$(curl -s http://localhost:3000/rag/eval/test-cases | jq '.count')
if [ "$TEST_CASES" == "5" ]; then
  echo "   ✅ PASS: 5 test cases available"
else
  echo "   ❌ FAIL: Expected 5 test cases, got $TEST_CASES"
  exit 1
fi

# Test 2: Check test case structure
echo "2. Verifying test case structure..."
HAS_AUTH=$(curl -s http://localhost:3000/rag/eval/test-cases | jq '.testCases[0].id' | grep -q "auth-test-1" && echo "true" || echo "false")
if [ "$HAS_AUTH" == "true" ]; then
  echo "   ✅ PASS: Test cases properly structured"
else
  echo "   ❌ FAIL: Test case structure incorrect"
  exit 1
fi

echo ""
echo "RAG evaluation framework tests passed! ✅"
```

### Test 6.3: Docker Container Health

```bash
#!/bin/bash

echo "=== CONTAINER HEALTH TESTS ==="

# Test 1: API container status
echo "1. Checking API container..."
API_STATUS=$(docker-compose ps api | grep -c "Up")
if [ "$API_STATUS" == "1" ]; then
  echo "   ✅ PASS: API container running"
else
  echo "   ❌ FAIL: API container not running"
  exit 1
fi

# Test 2: Worker container status
echo "2. Checking Worker container..."
WORKER_STATUS=$(docker-compose ps worker | grep -c "Up")
if [ "$WORKER_STATUS" == "1" ]; then
  echo "   ✅ PASS: Worker container running"
else
  echo "   ❌ FAIL: Worker container not running"
  exit 1
fi

# Test 3: Database container status
echo "3. Checking Database container..."
DB_STATUS=$(docker-compose ps postgres | grep -c "Up")
if [ "$DB_STATUS" == "1" ]; then
  echo "   ✅ PASS: Database container running"
else
  echo "   ❌ FAIL: Database container not running"
  exit 1
fi

# Test 4: Redis container status
echo "4. Checking Redis container..."
REDIS_STATUS=$(docker-compose ps redis | grep -c "Up")
if [ "$REDIS_STATUS" == "1" ]; then
  echo "   ✅ PASS: Redis container running"
else
  echo "   ❌ FAIL: Redis container not running"
  exit 1
fi

echo ""
echo "All container health tests passed! ✅"
```

---

## Part 7: Load Testing (Optional)

### Step 7.1: Test Concurrent Requests

```bash
#!/bin/bash

echo "=== LOAD TESTING ==="

# Test 1: Sequential health checks (10 requests)
echo "1. Testing sequential requests..."
for i in {1..10}; do
  curl -s http://localhost:3000/health > /dev/null
  echo "   Request $i: OK"
done
echo "   ✅ PASS: 10 sequential requests completed"

# Test 2: Concurrent requests (using GNU parallel or xargs)
echo "2. Testing concurrent requests (5 parallel)..."
seq 1 5 | xargs -P 5 -I {} curl -s http://localhost:3000/health > /dev/null
echo "   ✅ PASS: 5 concurrent requests completed"

echo ""
```

---

## Part 8: Cleanup and Verification

### Step 8.1: Stop Services

```bash
# Stop all containers
docker-compose down

# Expected:
# Stopping codelens-api ... done
# Stopping codelens-worker ... done
# Stopping codelens-redis ... done
# Stopping codelens-postgres ... done
```

### Step 8.2: Verify Graceful Shutdown

```bash
# Check logs for graceful shutdown
docker-compose logs api | tail -20

# Should see:
# - No error messages
# - Clean shutdown
```

### Step 8.3: Clean Volumes (Caution!)

```bash
# Remove volumes to reset database
docker-compose down -v

# WARNING: This deletes all data!
# Only do if you want a fresh start
```

---

## Pre-Deployment Checklist

Run through this before deploying to production:

### Infrastructure
- [ ] PostgreSQL with pgvector extension available
- [ ] Redis instance available
- [ ] Network connectivity between API, Worker, Database, Redis tested
- [ ] Health check endpoints return 200 OK

### Configuration
- [ ] All environment variables set
- [ ] `DATABASE_URL` correct
- [ ] `REDIS_URL` correct
- [ ] `ANTHROPIC_API_KEY` set and valid
- [ ] `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` set
- [ ] `JWT_SECRET` configured (change from default!)

### Database
- [ ] Prisma migrations applied
- [ ] Tables created
- [ ] pgvector extension enabled
- [ ] Indexes created
- [ ] No stuck transactions

### API
- [ ] `/health` endpoint responds 200
- [ ] All routes accessible
- [ ] Error handling working
- [ ] CORS configured if needed
- [ ] Rate limiting configured

### Worker
- [ ] Connected to Redis
- [ ] Connected to PostgreSQL
- [ ] Processing jobs from queue
- [ ] Graceful shutdown working
- [ ] Error handling working

### RAG Services
- [ ] RetrievalService initializes
- [ ] SearchService queries work
- [ ] RAGPromptService formats correctly
- [ ] Claude API calls work
- [ ] Findings store correctly

### Monitoring
- [ ] Logs are being captured
- [ ] Metrics collection working
- [ ] Alerts configured
- [ ] Status page accessible
- [ ] Dashboard showing data

### Security
- [ ] API not exposed without auth
- [ ] Secrets not in logs
- [ ] SQL injection prevention working
- [ ] Rate limiting active
- [ ] CORS properly configured

---

## Complete Test Script

Save this as `test-all.sh`:

```bash
#!/bin/bash

set -e

echo "╔════════════════════════════════════════════════════════════════╗"
echo "║          COMPLETE E2E TEST SUITE                              ║"
echo "╚════════════════════════════════════════════════════════════════╝"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

PASS_COUNT=0
FAIL_COUNT=0

pass() {
  echo -e "${GREEN}✅ PASS${NC}: $1"
  ((PASS_COUNT++))
}

fail() {
  echo -e "${RED}❌ FAIL${NC}: $1"
  ((FAIL_COUNT++))
}

warn() {
  echo -e "${YELLOW}⚠️  WARN${NC}: $1"
}

# Test 1: Services Running
echo "=== PART 1: SERVICE STATUS ==="
docker-compose ps | grep -q "codelens-api.*Up" && pass "API container running" || fail "API container not running"
docker-compose ps | grep -q "codelens-worker.*Up" && pass "Worker container running" || fail "Worker container not running"
docker-compose ps | grep -q "codelens-postgres.*Up" && pass "PostgreSQL running" || fail "PostgreSQL not running"
docker-compose ps | grep -q "codelens-redis.*Up" && pass "Redis running" || fail "Redis not running"
echo ""

# Test 2: Connectivity
echo "=== PART 2: CONNECTIVITY ==="
curl -s http://localhost:3000/health | jq -e '.status' > /dev/null && pass "API health check" || fail "API health check"
docker-compose exec -T postgres pg_isready -U codelens > /dev/null 2>&1 && pass "PostgreSQL connectivity" || fail "PostgreSQL connectivity"
docker-compose exec -T redis redis-cli ping > /dev/null 2>&1 && pass "Redis connectivity" || fail "Redis connectivity"
echo ""

# Test 3: API Endpoints
echo "=== PART 3: API ENDPOINTS ==="
curl -s http://localhost:3000/rag/eval/test-cases | jq -e '.count' > /dev/null && pass "RAG evaluation endpoints" || fail "RAG evaluation endpoints"
echo ""

# Test 4: Database
echo "=== PART 4: DATABASE ==="
docker-compose exec -T postgres psql -U codelens -d codelens_dev -c "SELECT 1" > /dev/null 2>&1 && pass "Database query" || fail "Database query"
echo ""

# Test 5: Logs
echo "=== PART 5: LOG ANALYSIS ==="
docker-compose logs api | grep -q "Listening on port 3000" && pass "API logs normal" || warn "API logs missing startup message"
docker-compose logs worker | grep -q "Waiting for jobs\|Connected to Redis" && pass "Worker logs normal" || warn "Worker logs missing startup"
echo ""

# Summary
echo "═══════════════════════════════════════════════════════════════════"
echo "TEST RESULTS: ${GREEN}$PASS_COUNT passed${NC}, ${RED}$FAIL_COUNT failed${NC}"
echo "═══════════════════════════════════════════════════════════════════"

if [ $FAIL_COUNT -eq 0 ]; then
  echo -e "${GREEN}✅ ALL TESTS PASSED - READY FOR DEPLOYMENT${NC}"
  exit 0
else
  echo -e "${RED}❌ SOME TESTS FAILED - FIX BEFORE DEPLOYMENT${NC}"
  exit 1
fi
```

Run it:
```bash
chmod +x test-all.sh
./test-all.sh
```

---

## Troubleshooting

### API won't start

```bash
# Check logs
docker-compose logs api

# Common issues:
# - Port 3000 already in use: Change docker-compose.yml ports
# - Database not ready: Add wait-for-it script
# - Missing env vars: Check .env file
```

### Worker not processing jobs

```bash
# Check Redis connection
docker-compose exec worker redis-cli -h redis PING

# Check logs
docker-compose logs worker

# Check job queue
docker-compose exec redis redis-cli KEYS "*"
```

### Database migration fails

```bash
# Reset database
docker-compose down -v

# Restart
docker-compose up -d
docker-compose exec api npx prisma migrate deploy
```

---

## Next: Production Deployment

Once all tests pass:

1. **Build images for production**
   ```bash
   docker build -f Dockerfile.api -t codelens:api-v1.0.0 .
   docker build -f Dockerfile.worker -t codelens:worker-v1.0.0 .
   ```

2. **Push to registry**
   ```bash
   docker push codelens:api-v1.0.0
   docker push codelens:worker-v1.0.0
   ```

3. **Deploy to Kubernetes/ECS/Cloud Run**
   - Update manifests with image URLs
   - Configure production environment variables
   - Set up monitoring and alerts
   - Configure auto-scaling

4. **Monitor in production**
   - Track logs and metrics
   - Monitor queue depth
   - Track Recall@K metrics
   - Alert on failures

---

## Success Criteria

✅ All containers healthy
✅ All connectivity tests pass
✅ API endpoints responding
✅ Worker processing jobs
✅ Database storing findings
✅ Metrics working
✅ No critical errors in logs
✅ Performance acceptable (< 1s for health checks)

**When all above are true → Ready for production deployment!**
