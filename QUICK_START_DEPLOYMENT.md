# Quick Start & Deployment Guide

## 5-Minute Local Startup

### Prerequisites
- Docker Desktop running
- At least 4GB RAM available
- Port 3000 available (API)

### Step 1: Start Services (30 seconds)

```bash
cd /Users/utkarsh/Desktop/CodeLensAI
docker-compose up -d
sleep 30
```

### Step 2: Verify Health (30 seconds)

```bash
# Health check
curl http://localhost:3000/health

# Should return: {"status":"ok","timestamp":"..."}
```

### Step 3: Test Evaluation Endpoint (30 seconds)

```bash
curl http://localhost:3000/rag/eval/test-cases | jq '.count'

# Should return: 5
```

**✅ Ready to use!**

---

## Testing the RAG System

### Test 1: Health Check (30 seconds)

```bash
echo "Checking API health..."
curl -s http://localhost:3000/health | jq .
```

### Test 2: View Test Cases (1 minute)

```bash
echo "Viewing evaluation test cases..."
curl -s http://localhost:3000/rag/eval/test-cases | jq '.testCases[0]'
```

Expected output shows first test case (auth-test-1).

### Test 3: View Logs (2 minutes)

```bash
# Check API logs
echo "=== API LOGS ==="
docker-compose logs api | tail -20

# Check Worker logs
echo ""
echo "=== WORKER LOGS ==="
docker-compose logs worker | tail -20
```

### Test 4: Database Access (2 minutes)

```bash
# List all tables
docker-compose exec postgres psql -U codelens -d codelens_dev -c "\\dt"

# Count records (if any exist)
docker-compose exec postgres psql -U codelens -d codelens_dev -c "
  SELECT COUNT(*) as repositories FROM \"Repository\";
  SELECT COUNT(*) as pull_requests FROM \"PullRequest\";
  SELECT COUNT(*) as reviews FROM \"Review\";
"
```

### Test 5: Redis Queue (2 minutes)

```bash
# Check Redis status
docker-compose exec redis redis-cli INFO stats

# Check for queued jobs
docker-compose exec redis redis-cli KEYS "*"
```

---

## Manual End-to-End Test (Without GitHub)

### Step 1: Create Test Data (3 minutes)

```bash
# Connect to database
docker-compose exec postgres psql -U codelens -d codelens_dev << 'EOF'

-- Create test user
INSERT INTO "User" (id, email, "githubUsername", "githubUserId") 
VALUES ('test-user-1', 'test@example.com', 'testuser', '999999')
ON CONFLICT DO NOTHING;

-- Create test repository
INSERT INTO "Repository" (
  id, "githubRepoId", "fullName", "ownerId", name, "ownerLogin", 
  "htmlUrl", private, description, "createdAt", "updatedAt"
) VALUES (
  'test-repo-1', '888888', 'testuser/codelens-test', 'test-user-1', 
  'codelens-test', 'testuser', 'https://github.com/testuser/codelens-test',
  false, 'Test repository for RAG', NOW(), NOW()
)
ON CONFLICT DO NOTHING;

-- Create test PR
INSERT INTO "PullRequest" (
  id, "repositoryId", "githubPrId", number, title, description, 
  "headSha", "headRef", "baseRef", state, "authorLogin", "htmlUrl",
  "createdAt", "updatedAt"
) VALUES (
  'test-pr-1', 'test-repo-1', '777777', 1, 
  'Add JWT authentication', 'Implements JWT token refresh logic',
  'abc123def456789', 'feature/jwt-auth', 'main', 'OPEN', 'testuser',
  'https://github.com/testuser/codelens-test/pull/1',
  NOW(), NOW()
)
ON CONFLICT DO NOTHING;

-- Create test review
INSERT INTO "Review" (
  id, "pullRequestId", status, "createdAt", "updatedAt"
) VALUES (
  'test-review-1', 'test-pr-1', 'COMPLETED', NOW(), NOW()
)
ON CONFLICT DO NOTHING;

-- Verify insertion
SELECT COUNT(*) FROM "Repository";
SELECT COUNT(*) FROM "PullRequest";
SELECT COUNT(*) FROM "Review";

EOF
```

### Step 2: Query Test Data (2 minutes)

```bash
# View created data
docker-compose exec postgres psql -U codelens -d codelens_dev << 'EOF'

\echo "=== REPOSITORIES ==="
SELECT id, "fullName", "ownerId" FROM "Repository" LIMIT 5;

\echo ""
\echo "=== PULL REQUESTS ==="
SELECT id, number, title, "baseRef", "headRef" FROM "PullRequest" LIMIT 5;

\echo ""
\echo "=== REVIEWS ==="
SELECT id, "pullRequestId", status FROM "Review" LIMIT 5;

EOF
```

---

## Production Deployment Steps

### Pre-Deployment: Final Checks

```bash
#!/bin/bash

echo "=== PRE-DEPLOYMENT CHECKLIST ==="

checks_passed=0
checks_total=0

check() {
  ((checks_total++))
  if eval "$1" > /dev/null 2>&1; then
    echo "✅ $2"
    ((checks_passed++))
  else
    echo "❌ $2"
  fi
}

check "curl -s http://localhost:3000/health | jq -e '.status'" \
      "API health check"
check "docker-compose ps | grep -q 'codelens-postgres.*Up'" \
      "PostgreSQL running"
check "docker-compose ps | grep -q 'codelens-redis.*Up'" \
      "Redis running"
check "docker-compose ps | grep -q 'codelens-worker.*Up'" \
      "Worker running"
check "curl -s http://localhost:3000/rag/eval/test-cases | jq -e '.count'" \
      "RAG endpoints accessible"

echo ""
echo "Checks: $checks_passed/$checks_total passed"

if [ $checks_passed -eq $checks_total ]; then
  echo "✅ Ready for deployment!"
  exit 0
else
  echo "❌ Fix issues before deployment"
  exit 1
fi
```

Run it:
```bash
chmod +x pre-deploy-check.sh
./pre-deploy-check.sh
```

### Step 1: Build Production Images

```bash
# Build API image
docker build -f Dockerfile.api -t codelens:api-v1.0.0 .

# Build Worker image
docker build -f Dockerfile.worker -t codelens:worker-v1.0.0 .

# Verify images created
docker images | grep codelens
```

### Step 2: Test Production Images Locally

```bash
# Create .env for production
cat > .env.production << 'EOF'
NODE_ENV=production
DB_USER=codelens
DB_PASSWORD=secure-password-here
DB_NAME=codelens_prod
DATABASE_URL=postgresql://codelens:secure-password-here@postgres:5432/codelens_prod
REDIS_URL=redis://redis:6379
GITHUB_CLIENT_ID=your-github-client-id
GITHUB_CLIENT_SECRET=your-github-secret
ANTHROPIC_API_KEY=your-anthropic-key
JWT_SECRET=your-jwt-secret-min-32-chars
PORT=3000
NODE_ENV=production
EOF

# Update docker-compose to use production images
# Edit docker-compose.yml: change service api/worker to use built images
```

### Step 3: Push to Container Registry

```bash
# Login to your registry (Docker Hub, ECR, GCR, etc)
docker login

# Tag images for registry
docker tag codelens:api-v1.0.0 your-registry/codelens:api-v1.0.0
docker tag codelens:worker-v1.0.0 your-registry/codelens:worker-v1.0.0

# Push to registry
docker push your-registry/codelens:api-v1.0.0
docker push your-registry/codelens:worker-v1.0.0
```

### Step 4: Deploy to Production

#### Option A: Docker Compose (Small scale)

```bash
# On production server
export DB_PASSWORD=your-secure-password
export GITHUB_CLIENT_ID=your-id
export GITHUB_CLIENT_SECRET=your-secret
export ANTHROPIC_API_KEY=your-key

docker-compose -f docker-compose.yml up -d
```

#### Option B: Kubernetes (Enterprise)

```yaml
# api-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: codelens-api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: codelens-api
  template:
    metadata:
      labels:
        app: codelens-api
    spec:
      containers:
      - name: api
        image: your-registry/codelens:api-v1.0.0
        ports:
        - containerPort: 3000
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: codelens-secrets
              key: database-url
        - name: REDIS_URL
          valueFrom:
            secretKeyRef:
              name: codelens-secrets
              key: redis-url
        livenessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 40
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 20
          periodSeconds: 5

---
# worker-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: codelens-worker
spec:
  replicas: 2
  selector:
    matchLabels:
      app: codelens-worker
  template:
    metadata:
      labels:
        app: codelens-worker
    spec:
      containers:
      - name: worker
        image: your-registry/codelens:worker-v1.0.0
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: codelens-secrets
              key: database-url
        - name: REDIS_URL
          valueFrom:
            secretKeyRef:
              name: codelens-secrets
              key: redis-url

Deploy:
kubectl apply -f api-deployment.yaml
kubectl apply -f worker-deployment.yaml
```

#### Option C: AWS ECS

```json
{
  "family": "codelens-api",
  "containerDefinitions": [
    {
      "name": "api",
      "image": "your-registry/codelens:api-v1.0.0",
      "essential": true,
      "portMappings": [
        {
          "containerPort": 3000,
          "hostPort": 3000,
          "protocol": "tcp"
        }
      ],
      "environment": [
        {
          "name": "NODE_ENV",
          "value": "production"
        }
      ],
      "secrets": [
        {
          "name": "DATABASE_URL",
          "valueFrom": "arn:aws:secretsmanager:..."
        }
      ],
      "healthCheck": {
        "command": ["CMD-SHELL", "curl -f http://localhost:3000/health || exit 1"],
        "interval": 30,
        "timeout": 5,
        "retries": 3,
        "startPeriod": 40
      }
    }
  ]
}
```

### Step 5: Configure Monitoring

```bash
# Example: Set up monitoring with DataDog, New Relic, or CloudWatch

# Basic Prometheus metrics endpoint
curl http://production-api:3000/metrics

# CloudWatch Logs (if using AWS)
# Configure log groups for /api and /worker

# Set up alerts for:
# - API response time > 1s
# - Worker job failure rate > 5%
# - Database connection pool exhausted
# - Redis queue depth > 1000
```

### Step 6: Database Migrations in Production

```bash
# SSH into production
ssh production-server

# Run migrations
docker exec codelens-api npx prisma migrate deploy

# Or with Kubernetes
kubectl exec -it deployment/codelens-api -- npx prisma migrate deploy
```

---

## Verification After Deployment

### Health Checks

```bash
# API health
curl https://api.yourdomain.com/health

# Expected: {"status":"ok",...}
```

### Metrics Collection

```bash
# View evaluation metrics
curl https://api.yourdomain.com/rag/eval/test-cases

# Run evaluation
curl -X POST https://api.yourdomain.com/rag/eval/run/repo-id
```

### Log Monitoring

```bash
# Check logs for errors
# CloudWatch / ELK / Datadog / etc

# Expected: No critical errors
# Warnings acceptable for initial deployment
```

### Performance Baseline

```bash
# Measure response times
for i in {1..100}; do
  time curl https://api.yourdomain.com/health
done

# Expected: < 200ms median
```

---

## Rollback Plan

If issues occur:

### Quick Rollback

```bash
# Stop deployment
docker-compose down

# Restart previous version
git checkout previous-tag
docker-compose up -d
```

### Data Safety

```bash
# PostgreSQL backups
docker exec codelens-postgres pg_dump -U codelens codelens_prod > backup.sql

# Redis persistence
docker-compose exec redis redis-cli BGSAVE
```

---

## Post-Deployment Checklist

- [ ] API responding to requests
- [ ] Worker processing jobs
- [ ] Database storing findings
- [ ] No critical errors in logs
- [ ] Metrics collection working
- [ ] Monitoring alerts active
- [ ] Backups configured
- [ ] Team notified
- [ ] Runbook documented
- [ ] Support contacts updated

---

## Support & Troubleshooting

### Common Issues

**API won't start**
```bash
# Check port conflict
lsof -i :3000

# Check environment variables
docker-compose exec api env | grep DATABASE
```

**Worker not processing**
```bash
# Check Redis connection
docker-compose exec worker redis-cli -h redis PING

# Check job queue
docker-compose exec redis redis-cli LLEN "bull:review:jobs"
```

**Database slow**
```bash
# Check connections
docker-compose exec postgres psql -U codelens -d codelens_prod -c "SELECT * FROM pg_stat_activity;"

# Check indexes
docker-compose exec postgres psql -U codelens -d codelens_prod -c "SELECT * FROM pg_stat_user_indexes;"
```

---

## Success Criteria

✅ API healthy and responding
✅ Worker processing jobs
✅ No critical errors
✅ Metrics working
✅ Performance acceptable
✅ Backups in place
✅ Monitoring active

**When all above → Deployment successful!**

---

## Next Steps

1. **Monitor** → Track metrics for 24 hours
2. **Optimize** → Based on actual traffic patterns
3. **Scale** → Add more worker replicas if needed
4. **Iterate** → Implement Phase 15+ improvements
