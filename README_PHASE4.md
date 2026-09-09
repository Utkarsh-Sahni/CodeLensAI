# Phase 4: Vector Search Retrieval - Getting Started

**Welcome!** Phase 4 is complete and ready to test.

---

## Quick Start

### 1. Read This First
- **[PHASE4_END_TO_END_TEST.md](PHASE4_END_TO_END_TEST.md)** ← Start here! Complete testing guide

### 2. Understand the Architecture
- **[PHASE4_VECTOR_SEARCH.md](PHASE4_VECTOR_SEARCH.md)** — How it works

### 3. Set It Up
- **[PHASE4_SETUP.md](PHASE4_SETUP.md)** — 5-minute setup

### 4. See It Work
- Run the test from PHASE4_END_TO_END_TEST.md
- Query: "What handles authentication?"
- Expected: Returns auth-related code ranked by similarity

---

## The Test (5 Minutes)

```bash
# Prerequisites: PostgreSQL, migration applied, repo ingested

# 1. Run query
curl -X POST http://localhost:3001/api/search/similar \
  -H "Cookie: session=YOUR_SESSION" \
  -d '{"query":"What handles authentication?","repositoryId":"REPO_ID"}'

# 2. See results
[
  { content: "SessionGuard...", similarity: 0.94, filePath: "src/modules/auth/session.guard.ts" },
  { content: "validateSession...", similarity: 0.91, filePath: "src/modules/auth/session.service.ts" },
  ...
]

# 3. Celebrate! 🎉
# Your RAG system works!
```

---

## Files to Know

| File | Purpose |
|------|---------|
| `search.service.ts` | The search engine |
| `search.controller.ts` | API endpoints |
| `search.module.ts` | Module registration |
| `migration.sql` | Database index |

---

## Documentation Map

| If you want to... | Read... |
|---|---|
| Test it now | PHASE4_END_TO_END_TEST.md |
| Understand it | PHASE4_VECTOR_SEARCH.md |
| Set it up | PHASE4_SETUP.md |
| Check the code | PHASE4_VERIFICATION.md |
| Quick reference | PHASE4_QUICK_REFERENCE.md |
| Complete flow | PHASE3_TO_PHASE5_FLOW.md |
| Status report | PHASE4_STATUS.md |
| Milestone summary | MILESTONE_PHASE4_COMPLETE.md |

---

## What Phase 4 Does

**Before Phase 4:**
- Code is ingested and embedded (Phase 3)
- Vectors sit in database (pgvector)
- No way to use them

**After Phase 4:**
- Ask: "What handles authentication?"
- Get: Top 5 auth-related code files
- Ranked: By relevance (similarity 0-1)
- Fast: <100ms per query

---

## Success Criteria

When you run the test and get this:

```
Query: "What handles authentication?"

Results:
1. session.guard.ts (0.94)
2. session.service.ts (0.91)
3. auth.controller.ts (0.89)
4. current-user.decorator.ts (0.87)
5. auth.service.ts (0.85)

Time: <100ms ✅
```

**You've built your first working RAG system!** 🎉

---

## Next: Phase 5

Once Phase 4 works, you can integrate it into PR reviews:

```typescript
// For each PR change, get context
const context = await searchService.searchSimilarCode(
  change.content,
  repositoryId,
  { branch: pr.headRef, commitSha: pr.headSha }
);

// Pass to Claude
const review = await claude.generateReview(
  change.content,
  context.map(c => c.content).join('\n'),  // ← Context!
  pr.title
);

// Result: BETTER REVIEWS
```

---

## Keys to Success

1. **Database must be running** — PostgreSQL on localhost:5432
2. **Migration must be applied** — `pnpm prisma migrate deploy`
3. **Repository must be ingested** — Phase 3 must be complete
4. **Dev server must be running** — `pnpm dev`

---

## Questions?

| If you get... | See... |
|---|---|
| Type errors | PHASE4_VERIFICATION.md |
| Database errors | PHASE4_END_TO_END_TEST.md (Troubleshooting) |
| Setup questions | PHASE4_SETUP.md |
| How something works | PHASE4_VECTOR_SEARCH.md |

---

## One More Thing

The real milestone isn't "code compiles".

**The real milestone is:**
```
Query: "What handles authentication?"
Get: Actual auth code from database
Ranked: By relevance
```

When that works = RAG foundation proven! ✅

---

Ready? → See **PHASE4_END_TO_END_TEST.md** for the complete test 🚀
