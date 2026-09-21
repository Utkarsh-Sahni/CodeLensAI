# Quick Start - 5 Minutes to Running

**TL;DR**: Get CodeLensAI running locally in 5 minutes.

---

## 🎯 Prerequisites (Check these first)

```bash
node --version        # Should be v18+
pnpm --version       # Should be v8+
docker --version     # Should be installed
```

Missing any? Install from:
- Node.js: https://nodejs.org
- Docker: https://www.docker.com/products/docker-desktop

---

## ⚡ 5-Minute Setup

### Minute 1: Clone & Install

```bash
cd /Users/utkarsh/Desktop/CodeLensAI

# Install all dependencies (2 min)
pnpm install
```

### Minute 2: Start Infrastructure

```bash
# Terminal 1: Start database + cache (1 min)
docker-compose up -d postgres redis

# Wait for them to be healthy
docker-compose ps
```

### Minute 3: Setup Database

```bash
# Terminal 1 (continue)
cd apps/api

# Initialize database (1 min)
pnpm prisma migrate dev

# When prompted:
# Name your migration: "initial"
# Should complete in ~30 seconds
```

### Minute 4: Start API

```bash
# Terminal 2: Start API server (1 min)
cd /Users/utkarsh/Desktop/CodeLensAI
pnpm dev:api

# Wait for this message:
# "API running on http://localhost:8080"
```

### Minute 5: Verify

```bash
# Terminal 3: Test health (1 min)
curl http://localhost:8080/health

# Expected:
# {"status":"ok","database":"connected","redis":"connected"}
```

✅ **Done!** You're running!

---

## 🧪 Quick Tests (Next 2 minutes)

### Test 1: API Health
```bash
curl http://localhost:8080/health
```
✅ Should return: `{"status":"ok",...}`

### Test 2: List Repositories (no data yet)
```bash
curl http://localhost:8080/repositories
```
✅ Should return: `[]` (empty list)

### Test 3: Check Database
```bash
psql postgresql://codelens:dev-password@localhost:5432/codelens_dev -c "SELECT COUNT(*) FROM repositories;"
```
✅ Should return: `0`

---

## 📊 Terminal Layout (Recommended)

```
┌─────────────────────────────────────┐
│  Terminal 1: Docker Compose         │
│  docker-compose up -d postgres redis│
│  docker-compose logs -f             │
├─────────────────────────────────────┤
│  Terminal 2: API Server             │
│  pnpm dev:api                       │
│  [Nest] API running on :8080        │
├─────────────────────────────────────┤
│  Terminal 3: Testing                │
│  curl, queries, etc                 │
└─────────────────────────────────────┘
```

---

## 🚀 Next: Full E2E Testing

Once basic tests pass, follow **LOCAL_SETUP_E2E_GUIDE.md** for:
- GitHub OAuth setup
- Repository ingestion
- Code review testing
- RAG quality checks
- Full end-to-end flow

---

## ⚠️ Common Issues

### "Address already in use"
```bash
# Port 8080 already taken
lsof -i :8080        # Find what's using it
kill -9 <PID>        # Kill it
pnpm dev:api         # Start again
```

### "Cannot connect to database"
```bash
# PostgreSQL not running
docker-compose up -d postgres
docker-compose ps    # Verify "healthy"
```

### "Prisma migrations failed"
```bash
# Reset database
cd apps/api
pnpm prisma migrate reset
# Answer "y" to drop database and re-create
```

---

## 📚 Need More?

- **Full setup guide**: See `LOCAL_SETUP_E2E_GUIDE.md`
- **Docker deployment**: See `DEVSERVER_AND_DOCKER_GUIDE.md`
- **Troubleshooting**: See `ALL_FIXES_SUMMARY.md`
- **Architecture**: See `MASTER_RAG_SUMMARY.md`

---

## ✅ Checklist

- [ ] Node v18+, pnpm v8+, Docker installed
- [ ] `pnpm install` completed
- [ ] Docker containers running (postgres, redis)
- [ ] `pnpm prisma migrate dev` completed
- [ ] `pnpm dev:api` shows "API running"
- [ ] `curl http://localhost:8080/health` returns OK

**If all checked**: You're ready! 🎉

---

## 🛑 Stop Everything

```bash
# Stop API (Terminal 2)
Ctrl+C

# Stop Docker (Terminal 1)
docker-compose down
```

**Data is preserved** in Docker volumes. Restart with:
```bash
docker-compose up -d postgres redis
pnpm dev:api
```
