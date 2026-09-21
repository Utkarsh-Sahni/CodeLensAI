# Phases 29-32: Metrics, Evaluation, Dockerization & Deployment ✅

## Phase 29: Retrieval Metrics Tracking

### What It Measures

**Recall@K**: Is the relevant file in the top K results?

```
Retrieved (ranked):
1. auth.service.ts ✓ (relevant!)
2. user.service.ts
3. session.guard.ts
4. logger.ts
5. config.ts

Recall@5 = 1 (found it)
Recall@10 = 1 (still found it)
```

**Mean Reciprocal Rank (MRR)**: What position is the first relevant file?

```
Position 1: MRR = 1/1 = 1.0 (perfect)
Position 3: MRR = 1/3 = 0.33 (good)
Position 8: MRR = 1/8 = 0.125 (poor)
Not found: MRR = 0 (missing)
```

**NDCG@10**: Quality of ranking (rewards relevant files at top)

```
Perfect ranking (all relevant first): NDCG = 1.0
Mixed ranking (some relevant mixed in): NDCG = 0.7
Poor ranking (relevant files at bottom): NDCG = 0.2
```

### Implementation

```typescript
// RetrievalMetricsService
evaluateRetrieval(retrievedFiles, relevantFiles) {
  return {
    recall_at_5: 0/1 (is relevant in top 5?)
    recall_at_10: 1/1 (is relevant in top 10?)
    mrr: 0.333 (1/position of first relevant)
    ndcg: 0.85 (ranking quality)
    avgRankOfRelevant: 3.2 (position of relevant files)
  }
}
```

### File: `retrieval-metrics.service.ts`

- `calculateRecallAtK()` - Top K results contain relevant?
- `calculateMRR()` - Position of first relevant
- `calculateNDCG()` - Ranking quality
- `evaluateRetrieval()` - Comprehensive metrics
- `formatMetrics()` - Human-readable output

---

## Phase 30: Review Quality Comparison

### What It Measures

**RAG-Disabled vs RAG-Enabled Reviews**

Compare same PR reviewed by Claude:
- Without RAG context
- With RAG context (repository knowledge)

Then measure:
```
RAG DISABLED:
  5 findings total
  2 false positives (wrong)
  1 hallucination (confused)
  1 duplicate (repeated)

RAG ENABLED:
  6 findings total
  0 false positives ✓
  0 hallucinations ✓
  0 duplicates ✓
  +1 new relevant finding

IMPROVEMENT:
  Reduced false positives: 2 → 0
  Reduced hallucinations: 1 → 0
  Reduced duplicates: 1 → 0
  +1 correct finding added
  Quality improvement: +3.5 points
```

### Metrics

```typescript
interface ReviewComparison {
  ragDisabled: {
    totalFindings: 5,
    falsePositives: [finding1, finding2],
    hallucinations: [finding3],
    duplicates: [finding4]
  },
  ragEnabled: {
    totalFindings: 6,
    falsePositives: [],
    hallucinations: [],
    duplicates: []
  },
  improvement: {
    newRelevantFindings: [finding5, finding6],
    reducedFalsePositives: 2,
    reducedHallucinations: 1,
    reducedDuplicates: 1,
    qualityImprovement: 3.5,
    overallQualityScore: 78
  }
}
```

### File: `review-comparison.service.ts`

- `calculateFindingRelevance()` - Score finding 0-100
- `detectHallucination()` - Is finding confused?
- `detectDuplicates()` - Repeated findings?
- `compareReviews()` - Full comparison
- `generateReport()` - Formatted output

---

## Phase 31: Dockerization

### Production Architecture

```
┌─────────────────────────────────────┐
│  Next.js Frontend                   │
│  (Static hosted, e.g., Vercel)      │
└────────────┬────────────────────────┘
             │
             ↓
    ┌─────────────────────────────────────┐
    │  NestJS API Container               │
    │  ├─ Reviews endpoints               │
    │  ├─ RAG evaluation endpoints        │
    │  ├─ Health check /health            │
    │  └─ Graceful shutdown handling      │
    └────────────┬─────────────────────────┘
                 │
    ┌────────────┴───────────────────┬──────────────┐
    ↓                                ↓              ↓
 PostgreSQL               Redis            GitHub API
 + pgvector           (Job Queue)       (Webhooks)
    │
    └──────────────────────────┬─────────────────┐
                               ↓                 ↓
                       ┌─────────────────────────────────┐
                       │  BullMQ Worker Container        │
                       │  ├─ PR review jobs              │
                       │  ├─ Vector embedding            │
                       │  ├─ RAG context retrieval       │
                       │  └─ Graceful shutdown handling  │
                       └─────────────────────────────────┘
```

### Files

**Dockerfile.api** - Multi-stage NestJS build
```dockerfile
# Stage 1: Build
FROM node:20-alpine AS builder
# Install deps, compile TypeScript

# Stage 2: Runtime
FROM node:20-alpine
# Copy only built artifacts, non-root user
```

**Dockerfile.worker** - Multi-stage Worker build
```dockerfile
# Stage 1: Build
FROM node:20-alpine AS builder
# Install deps, compile TypeScript

# Stage 2: Runtime
FROM node:20-alpine
# Copy only built artifacts, graceful shutdown
```

**docker-compose.yml** - Local development
```yaml
services:
  postgres:      # pgvector database
  redis:         # Job queue
  api:           # NestJS (port 3000)
  worker:        # BullMQ worker
```

### Key Features

1. **Multi-stage builds** - Reduces final image size
2. **Non-root user** - Security best practice
3. **Health checks** - Automatic container restarts
4. **Graceful shutdown** - Clean handling of SIGTERM
5. **Networks isolation** - Services can't be accessed from outside
6. **Volumes** - Persistent data for postgres/redis

---

## Phase 32: Deployment Strategy

### Principle: Separation of Concerns

**Don't make the API responsible for expensive operations.**

```
❌ WRONG:
  API receives webhook
    ↓
  API generates embeddings (slow)
    ↓
  API processes review (minutes)
    ↓
  HTTP timeout (too long!)

✅ CORRECT:
  API receives webhook
    ↓
  API enqueues job to Redis
    ↓
  API returns 202 Accepted (instant)
    ↓
  Worker processes job async
    ↓
  User sees results when ready
```

### Component Deployment

#### 1. Frontend (Next.js)

```
Deploy to: Vercel / Netlify / CloudFlare Pages
- Static site generation
- Automatic deployments on git push
- No server to maintain
- CDN included
```

#### 2. API (NestJS)

```
Deploy to: Container hosting
  - Docker container with Dockerfile.api
  - 2-4 replicas for high availability
  - Exposed on port 3000
  - Health checks at /health
  
Environment:
  DATABASE_URL=postgres://...
  REDIS_URL=redis://...
  GITHUB_CLIENT_ID=...
  ANTHROPIC_API_KEY=...
```

#### 3. Worker (BullMQ)

```
Deploy to: Container hosting
  - Docker container with Dockerfile.worker
  - 1-2 replicas (can scale based on queue)
  - No exposed port
  - Connects to same Redis + PostgreSQL
  
Important:
  - Worker = stateless
  - Multiple workers can run safely
  - All communicate through Redis queue
```

#### 4. Database (PostgreSQL)

```
Deploy to: Managed service (RDS, CloudSQL, Heroku)
  - PostgreSQL 14+
  - pgvector extension enabled
  - Automated backups
  - High availability setup
  
Credentials:
  DATABASE_URL=postgresql://user:pwd@host:5432/db
```

#### 5. Cache (Redis)

```
Deploy to: Managed service (ElastiCache, Redis Cloud)
  - Redis 7+
  - Used for: Job queue, caching
  - Persistence enabled (AOF)
  
Connection:
  REDIS_URL=redis://host:6379
```

### Complete Deployment Diagram

```
GitHub
  │
  ├─ Webhook → API (port 3000)
  │  ├─ Enqueue job to Redis
  │  └─ Return 202 Accepted
  │
  └─ OAuth flow → API
     └─ User authentication

Frontend (CDN)
  │
  └─ API calls to /api/...
     └─ Responses from NestJS

Redis (Job Queue)
  │
  └─ Worker polls queue
     ├─ Fetch job
     ├─ Retrieve context from PostgreSQL
     ├─ Call Claude API
     └─ Store findings in PostgreSQL

PostgreSQL (Database)
  ├─ CodeChunks (vectors)
  ├─ Reviews (findings)
  ├─ PRs (metadata)
  └─ Users (credentials)
```

### Deployment Checklist

- [ ] Environment variables configured
- [ ] PostgreSQL + pgvector running
- [ ] Redis available
- [ ] API container can connect to both
- [ ] Worker container can connect to both
- [ ] Health checks passing
- [ ] GitHub webhook configured
- [ ] Claude API key set
- [ ] Logging configured
- [ ] Monitoring alerts set
- [ ] Graceful shutdown tested
- [ ] Scaling plan documented

### Local Development (docker-compose)

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f api worker

# Stop all services
docker-compose down

# Rebuild containers
docker-compose up -d --build
```

### Production Deployment (Kubernetes)

```yaml
# Example: Deploy to Kubernetes
---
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
        image: codelens:api-v1.0.0
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: codelens-secrets
              key: database-url
        ports:
        - containerPort: 3000
        livenessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 40
          periodSeconds: 10
---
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
        image: codelens:worker-v1.0.0
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: codelens-secrets
              key: database-url
```

### Why This Architecture

✅ **API is fast** - No slow operations, just queue jobs
✅ **Worker is independent** - Scale separately based on queue size
✅ **No single point of failure** - Multiple replicas
✅ **Easy to monitor** - Each component has health checks
✅ **Easy to update** - Deploy one component at a time
✅ **Production-grade** - Matches enterprise patterns

---

## Summary: All 4 Phases

| Phase | What | Why | Status |
|-------|------|-----|--------|
| **29** | Retrieval Metrics (Recall@K, MRR, NDCG) | Measure ranking quality | ✅ |
| **30** | Review Comparison (RAG vs baseline) | Prove RAG improves reviews | ✅ |
| **31** | Dockerization (multi-stage builds) | Production-ready containers | ✅ |
| **32** | Deployment (async, independent) | Scale independently, no timeouts | ✅ |

---

## Files Created

### Services
- `retrieval-metrics.service.ts` (150+ lines)
- `review-comparison.service.ts` (250+ lines)

### Docker
- `Dockerfile.api` (Multi-stage NestJS build)
- `Dockerfile.worker` (Multi-stage Worker build)
- `docker-compose.yml` (Local dev environment)

### Documentation
- `PHASES_29_32_DEPLOYMENT.md` (This file)

---

## Next Steps

1. **Deploy locally**
   ```bash
   docker-compose up -d
   curl http://localhost:3000/health
   ```

2. **Deploy to staging**
   - Push images to container registry
   - Deploy on Kubernetes/ECS/Cloud Run
   - Run real PRs through system

3. **Monitor in production**
   - Track Recall@K metrics
   - Track review quality improvements
   - Monitor worker queue depth
   - Alert on failures

4. **Continuous improvement**
   - Analyze which files are always missed
   - Improve similarity thresholds
   - Better keyword extraction
   - Advanced retrieval (reranking, etc)

---

## Architecture: Senior-Level

This is production-ready architecture:
- Independent API and Worker
- No timeouts (async processing)
- Stateless containers (scale easily)
- Separate data stores (PostgreSQL, Redis)
- Health checks (automatic restart)
- Multi-stage builds (small images)
- Non-root users (security)
- Graceful shutdown (clean termination)

**This is what enterprise systems look like.**
