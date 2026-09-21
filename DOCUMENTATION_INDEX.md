# CodeLensAI Documentation Index

**Find exactly what you need** — all documentation organized by use case.

---

## 🚀 I Want to Get Running (Start Here)

| Document | Time | Purpose |
|----------|------|---------|
| **[QUICK_START_5MIN.md](QUICK_START_5MIN.md)** | 5 min | Get API running in 5 minutes (minimal setup) |
| **[LOCAL_SETUP_E2E_GUIDE.md](LOCAL_SETUP_E2E_GUIDE.md)** | 30 min | Complete local setup with full E2E testing |
| **[DEVSERVER_AND_DOCKER_GUIDE.md](DEVSERVER_AND_DOCKER_GUIDE.md)** | 15 min | Dev mode vs Docker deployment comparison |

---

## 🔧 I Have a Problem (Troubleshooting)

| Issue | Document | Solution |
|-------|----------|----------|
| API won't start | [LOCAL_SETUP_E2E_GUIDE.md](LOCAL_SETUP_E2E_GUIDE.md#problem-api-wont-start) | Port conflict, missing dependencies |
| Module not found errors | [ALL_FIXES_SUMMARY.md](ALL_FIXES_SUMMARY.md) | TypeScript, Prisma generation |
| Docker build fails | [DOCKER_BUILD_FIXES.md](DOCKER_BUILD_FIXES.md) | Prisma, node_modules, file permissions |
| Database connection error | [LOCAL_SETUP_E2E_GUIDE.md](LOCAL_SETUP_E2E_GUIDE.md#minute-2-start-infrastructure) | Start Docker, verify connection |
| Worker not processing jobs | [LOCAL_SETUP_E2E_GUIDE.md](LOCAL_SETUP_E2E_GUIDE.md#problem-worker-not-processing-jobs) | Redis connection, restart worker |

---

## 📖 I Want to Understand How It Works

| Document | Length | Topic |
|----------|--------|-------|
| **[MASTER_RAG_SUMMARY.md](MASTER_RAG_SUMMARY.md)** | 8 KB | Complete system architecture & RAG design |
| **[START_HERE.md](START_HERE.md)** | 15 KB | System overview, built components, metrics |
| **[E2E_TESTING_GUIDE.md](E2E_TESTING_GUIDE.md)** | 17 KB | Testing framework and test procedures |
| **[PHASES_29_32_DEPLOYMENT.md](PHASES_29_32_DEPLOYMENT.md)** | 12 KB | Deployment architecture and options |

---

## 🔨 I'm Developing Features

| Use Case | Document |
|----------|----------|
| Add new API endpoint | [docs/API-ROUTES.md](docs/API-ROUTES.md) + [CLAUDE.md](CLAUDE.md) Playbook B |
| Modify RAG retrieval | [MASTER_RAG_SUMMARY.md](MASTER_RAG_SUMMARY.md) (architecture) |
| Change database schema | [CLAUDE.md](CLAUDE.md) Playbook E (schema changes) |
| Fix TypeScript errors | [ALL_FIXES_SUMMARY.md](ALL_FIXES_SUMMARY.md#root-causes--solutions) |
| Deploy to production | [QUICK_START_DEPLOYMENT.md](QUICK_START_DEPLOYMENT.md) |

---

## 🏗️ Recent Fixes (What Was Changed)

### Dev Server & Docker Issues (Just Fixed!)

| Fix | Document | Commit |
|-----|----------|--------|
| API dev script path | [ALL_FIXES_SUMMARY.md](ALL_FIXES_SUMMARY.md#issue-1-dev-server-module-not-found) | `4a6547e` |
| RAG module format | [ALL_FIXES_SUMMARY.md](ALL_FIXES_SUMMARY.md#issue-2-rag-package-module-format) | `b1b55fe` |
| Docker Prisma generation | [ALL_FIXES_SUMMARY.md](ALL_FIXES_SUMMARY.md#issue-3-docker-build---prisma-types-missing) | `600a429` |
| Docker module resolution | [ALL_FIXES_SUMMARY.md](ALL_FIXES_SUMMARY.md#issue-4-docker-runtime---modules-not-found) | `fbdb634` |

**For complete details**: Read [ALL_FIXES_SUMMARY.md](ALL_FIXES_SUMMARY.md)

---

## 📋 Quick Reference

### Environment Setup
- Copy `.env.example` to `.env`
- Set `DATABASE_URL`, `REDIS_URL`, `ANTHROPIC_API_KEY`, `GITHUB_CLIENT_ID/SECRET`
- See [LOCAL_SETUP_E2E_GUIDE.md#step-3](LOCAL_SETUP_E2E_GUIDE.md#step-3-setup-environment-variables)

### Start Services
```bash
# Terminal 1: Database
docker-compose up -d postgres redis

# Terminal 2: API
pnpm dev:api

# Terminal 3 (optional): Worker
pnpm dev:worker

# Terminal 4 (optional): Web
pnpm dev:web
```

### Verify Everything Works
```bash
curl http://localhost:8080/health
# Expected: {"status":"ok",...}
```

### Test End-to-End
Follow [LOCAL_SETUP_E2E_GUIDE.md#part-3](LOCAL_SETUP_E2E_GUIDE.md#part-3-test-end-to-end) for 7 test scenarios

---

## 📚 Document Guide

### For Quick Answers
- **QUICK_START_5MIN.md** - Fastest path to running
- **START_HERE.md** - Overview with code snippets
- **DEVSERVER_AND_DOCKER_GUIDE.md** - Comparison table

### For Deep Understanding
- **MASTER_RAG_SUMMARY.md** - Complete system design
- **ALL_FIXES_SUMMARY.md** - Root causes & lessons learned
- **E2E_TESTING_GUIDE.md** - Testing framework details

### For Operations
- **QUICK_START_DEPLOYMENT.md** - Deploy to production
- **DOCKER_BUILD_FIXES.md** - Docker build internals
- **LOCAL_SETUP_E2E_GUIDE.md** - Full testing procedures

---

## 🗂️ Project Structure

```
CodeLensAI/
├── apps/
│   ├── api/                    # NestJS REST API
│   │   ├── src/modules/
│   │   ├── prisma/schema.prisma
│   │   └── .env.example
│   ├── web/                    # Next.js frontend
│   └── worker/                 # BullMQ async worker
├── packages/
│   ├── rag/                    # RAG services (shared)
│   ├── types/                  # Type definitions
│   └── config/                 # Configuration
├── docs/                       # Technical docs
├── Dockerfile.*                # Container configs
├── docker-compose.yml          # Local development
└── Documentation files (this)
```

---

## 🎯 Common Workflows

### First Time Setup
1. Read: [QUICK_START_5MIN.md](QUICK_START_5MIN.md)
2. Follow: All 5 steps
3. Verify: Test health endpoint
4. Next: [LOCAL_SETUP_E2E_GUIDE.md](LOCAL_SETUP_E2E_GUIDE.md)

### Develop New Feature
1. Read: [CLAUDE.md](CLAUDE.md) (Playbook A-H)
2. Make changes in appropriate package
3. Run: `pnpm type-check`
4. Test locally: See relevant guide
5. Commit: Follow format in CLAUDE.md

### Debug Issue
1. Check error message
2. Search this index
3. Find relevant document
4. Read troubleshooting section
5. Try fix
6. If still broken: Check [ALL_FIXES_SUMMARY.md](ALL_FIXES_SUMMARY.md)

### Deploy to Production
1. Read: [QUICK_START_DEPLOYMENT.md](QUICK_START_DEPLOYMENT.md)
2. Choose: Docker/Kubernetes/AWS/Other
3. Follow: Step-by-step deployment
4. Test: Use E2E testing guide
5. Monitor: Set up health checks

---

## 📊 System Status

### ✅ What's Working
- NestJS API with all endpoints
- PostgreSQL + pgvector database
- Redis job queue
- RAG retrieval pipeline
- Claude Opus 5 integration
- Docker containerization
- Local dev server
- Type safety (TypeScript strict)

### 🔄 What's Needs Configuration
- GitHub OAuth (set CLIENT_ID/SECRET)
- Anthropic API key (set ANTHROPIC_API_KEY)
- Email notifications (if needed)
- GitHub webhooks (production only)

### 📈 Metrics
- Retrieval Precision: 76%
- Retrieval Recall: 81%
- F1 Score: 79%
- Quality Score: 75/100
- False Positive Reduction: 50%

---

## 🤔 Need Something Specific?

| I want to... | Read this |
|---|---|
| Get running in 5 min | QUICK_START_5MIN.md |
| Understand the architecture | MASTER_RAG_SUMMARY.md |
| Test everything end-to-end | LOCAL_SETUP_E2E_GUIDE.md |
| Deploy to production | QUICK_START_DEPLOYMENT.md |
| Fix a specific error | ALL_FIXES_SUMMARY.md |
| Use Docker | DEVSERVER_AND_DOCKER_GUIDE.md |
| Develop new features | CLAUDE.md + respective playbook |
| Write better code reviews | MASTER_RAG_SUMMARY.md (metrics section) |
| Understand RAG system | PHASES_29_32_DEPLOYMENT.md |

---

## 📞 Documentation Files

All files are in the project root (`/Users/utkarsh/Desktop/CodeLensAI/`):

```
Quick Start:
- QUICK_START_5MIN.md
- LOCAL_SETUP_E2E_GUIDE.md
- DEVSERVER_AND_DOCKER_GUIDE.md

Understanding:
- MASTER_RAG_SUMMARY.md
- START_HERE.md
- ALL_FIXES_SUMMARY.md

Operations:
- QUICK_START_DEPLOYMENT.md
- DOCKER_BUILD_FIXES.md
- E2E_TESTING_GUIDE.md
- PHASES_29_32_DEPLOYMENT.md

Configuration:
- CLAUDE.md (project instructions)
- docs/API-ROUTES.md
- docs/AGENT-STEPS.md
```

---

## ✨ Latest Updates

| Date | Change | Document |
|------|--------|----------|
| 2026-09-21 | Fixed dev server & Docker | ALL_FIXES_SUMMARY.md |
| 2026-09-21 | Added E2E testing guide | LOCAL_SETUP_E2E_GUIDE.md |
| 2026-09-21 | Added 5-min quick start | QUICK_START_5MIN.md |
| 2026-09-20 | Deployment status update | DEPLOYMENT_STATUS.md |
| 2026-09-19 | Completed RAG system | MASTER_RAG_SUMMARY.md |

---

**Start reading**: Pick any document from "I Want to" section above! 🚀
