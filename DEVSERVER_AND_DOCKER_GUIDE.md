# Dev Server & Docker Setup Guide

## Local Development (Recommended for iteration)

### Start API Dev Server

```bash
cd /Users/utkarsh/Desktop/CodeLensAI

# Terminal 1: Start API
pnpm dev:api
# Output: API running on http://localhost:8080

# Terminal 2: Start Worker (if needed)
pnpm dev:worker

# Terminal 3: Start Web (if needed)
pnpm dev:web
```

### How it Works

The `pnpm dev:api` script runs:
```bash
nest build && node ./dist/apps/api/src/main.js
```

Why this approach?
- `nest build` compiles TypeScript to JavaScript
- Outputs to `dist/apps/api/src/main.js` (nested due to monorepo setup)
- `node ./dist/...` starts the compiled app
- Simple and direct - no watch mode complexity

### Verify It's Working

```bash
curl http://localhost:8080/health
# Expected: { "status": "ok" } or similar
```

---

## Docker Deployment (For production/testing)

### Prerequisites

```bash
# Ensure Docker is running
docker version

# Install docker-compose
docker-compose --version
```

### Start All Services

```bash
cd /Users/utkarsh/Desktop/CodeLensAI

# Bring up all containers
docker-compose up -d

# Verify they're running
docker-compose ps

# Check API is healthy
docker logs codelens-api
```

### Docker Architecture

```
┌─────────────────────────────────────────────┐
│         Docker Multi-Stage Build            │
├─────────────────────────────────────────────┤
│                                             │
│  Stage 1: Builder                          │
│  ├─ Install all dependencies (dev + prod)  │
│  ├─ Generate Prisma client                 │
│  ├─ Build NestJS app                       │
│  └─ Prune to prod-only deps                │
│                                             │
│  Stage 2: Runtime                          │
│  ├─ Copy /app from builder                 │
│  ├─ Create non-root user                   │
│  ├─ Set NODE_PATH=/app/node_modules        │
│  └─ Run: node apps/api/dist/apps/api/src/main.js
│                                             │
└─────────────────────────────────────────────┘
```

### Services in docker-compose.yml

| Service | Image | Port | Purpose |
|---------|-------|------|---------|
| **postgres** | pgvector/pgvector:pg16 | 5432 | Vector database for RAG |
| **redis** | redis:7-alpine | 6379 | Job queue & caching |
| **api** | codelensai-api | 3000 | NestJS REST API |
| **worker** | codelensai-worker | - | Async job processor |

### Environment Variables

Required for Docker (set in `.env` or `docker-compose.yml`):

```bash
# Database
DATABASE_URL=postgresql://codelens:dev-password@postgres:5432/codelens_dev

# Redis
REDIS_URL=redis://redis:6379

# GitHub OAuth
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_client_secret

# Claude API
ANTHROPIC_API_KEY=your_anthropic_api_key

# JWT
JWT_SECRET=dev-secret-key-change-in-production

# Server
PORT=3000
NODE_ENV=development
```

---

## Common Issues & Fixes

### ❌ `pnpm dev:api` fails with "Cannot find module"

**Cause**: Prisma client not generated

**Fix**:
```bash
cd apps/api
pnpm prisma:generate
pnpm build
pnpm dev
```

---

### ❌ Docker build fails: "Module 'DocumentLanguage' not exported"

**Cause**: Prisma client not regenerated during Docker build

**Fix**: Dockerfile already includes `pnpm prisma:generate` before build - this should be fixed. If not:
```bash
docker-compose build --no-cache api
```

---

### ❌ Docker runtime: "Cannot find module '@nestjs/core'"

**Cause**: node_modules not properly copied to runtime image, or file permissions wrong

**Fix**: 
1. Ensure COPY command copies entire `/app` from builder
2. Add `chown -R nodejs:nodejs /app` before changing USER
3. Set `ENV NODE_PATH=/app/node_modules`

Current Dockerfile.api does all three ✅

---

### ❌ Type errors in `pnpm type-check`

**Fix**:
```bash
# Regenerate Prisma client
cd apps/api
pnpm prisma:generate

# Then type-check
pnpm type-check
```

---

## Testing Both Setups

### Local Dev Mode (Fastest for iteration)

```bash
# Terminal 1
pnpm dev:api

# Terminal 2 - Test health endpoint
curl http://localhost:8080/health

# Terminal 3 - Check logs
# Watch the first terminal for NestJS bootstrap logs
```

**Pros**: 
- Fast rebuild (just TypeScript compilation)
- See logs immediately
- Easy to add console.log() debugging

**Cons**: 
- Need PostgreSQL & Redis running locally
- Manual dependency management

---

### Docker Mode (Production-like)

```bash
docker-compose up -d

# Wait for health checks to pass
docker-compose ps

# Check API is running
curl http://localhost:3000/health

# View logs
docker-compose logs -f api
```

**Pros**:
- Isolated environment
- Matches production exactly
- All dependencies containerized

**Cons**:
- Slower rebuild (full Docker build)
- Need Docker running

---

## Build Files & Paths

### TypeScript Configuration

**apps/api/tsconfig.json**
- `rootDir: "../../"` (monorepo-aware)
- Output: `dist/apps/api/src/main.js` (nested)

**packages/rag/tsconfig.json**
- `module: "commonjs"` (for Node.js import)
- Output: `dist/index.js`

### NestJS Configuration

**apps/api/nest-cli.json**
- Minimal config (just build options)
- Handles the nested path output automatically

### Docker Configuration

**Dockerfile.api** (62 lines)
1. Builder stage: Installs, builds, prunes
2. Runtime stage: Minimal image with just essentials
3. Non-root user for security
4. Health checks for orchestration

**Dockerfile.worker** (Similar to API)

**docker-compose.yml**
- Database setup with pgvector
- Redis for job queue
- Network isolation
- Health checks

---

## Quick Commands Reference

```bash
# Local Dev
pnpm install                 # Install all deps
pnpm build                   # Build all packages
pnpm type-check              # Type checking
pnpm dev:api                 # Start API dev server
pnpm dev:worker              # Start worker
pnpm dev:web                 # Start web frontend

# Docker
docker-compose up -d         # Start all services
docker-compose down          # Stop all services
docker-compose build         # Rebuild images
docker-compose logs api      # View API logs
docker-compose ps            # List services

# Testing
curl http://localhost:8080/health    # Dev mode
curl http://localhost:3000/health    # Docker mode
```

---

## Next Steps

1. **For Development**: Use `pnpm dev:api` (faster iteration)
2. **For Testing Docker**: Use `docker-compose up -d`
3. **For Production**: Deploy Docker images to your infrastructure
4. **For Debugging**: Check logs with `docker-compose logs <service>` or terminal output

---

## Architecture Summary

```
┌──────────────────────────────────────────────────────┐
│                   CodeLensAI System                   │
├──────────────────────────────────────────────────────┤
│                                                      │
│  [NestJS API]                [BullMQ Worker]         │
│  - REST endpoints            - Job processor         │
│  - Webhook receiver          - Claude integration    │
│  - RAG orchestration         - Async processing      │
│        │                             │                │
│        └─────────────┬───────────────┘                │
│                      ▼                                │
│        ┌─────────────────────────┐                   │
│        │   PostgreSQL + pgvector │ (RAG vectors)     │
│        │                         │                   │
│        │   Redis                 │ (Job queue)       │
│        └─────────────────────────┘                   │
│                                                      │
│  [Frontend: Next.js]                                │
│  - Dashboard                                        │
│  - Review interface                                 │
│  - Authentication                                   │
│                                                      │
└──────────────────────────────────────────────────────┘
```

Everything is type-safe, containerized, and production-ready! 🚀
