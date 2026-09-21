# Phase Roadmap Clarification

## Implemented Phases (7-9)

### Phase 7: PR-Aware Retrieval Service ✅
**File:** `apps/api/src/modules/search/retrieval.service.ts`

Intelligent retrieval that analyzes PR changes and generates targeted queries:
- Extracts function names, keywords, file patterns from changed files
- Generates 6-15 smart queries instead of random search
- Returns metadata-rich RetrievalContext[]

**Why:** Random queries miss related code. PR-aware queries find what matters.

---

### Phase 8: RAG Prompt Enhancement ✅
**File:** `apps/api/src/modules/ai/rag-prompt.service.ts`

Formats retrieved context for Claude with full metadata:
- Groups chunks by file path
- Includes symbol names, types, line numbers
- Shows relevance scores (0-100%)
- Adds instructions: cite your sources

**Why:** Without formatting, Claude gets code but can't cite it. Metadata prevents hallucinations.

---

### Phase 9: Commit-Aware Metadata & Filtering ✅
**Files:** 
- `apps/api/src/modules/search/retrieval.service.ts`
- `apps/api/src/modules/search/search.service.ts`

Tracks which commit version of code is retrieved:
- Every retrieval filtered by `{ commitSha }`
- Raw SQL: `WHERE rd.commitSha = $N`
- Multi-commit support: base + main comparisons
- Prevents stale code reviews

**Why:** Without commit tracking, PR reviews against wrong code = false findings.

**Example:**
```
Monday:  Commit A → index UserService v1
Tuesday: Commit B → UserService v2 (breaking)
Friday:  PR at base=A
Old way: Returns UserService (v1 or v2?) ❌
New way: Returns UserService v1 only (commitSha filter) ✅
```

---

## Future Phases

### Phase 10: ReviewProcessor Integration (NEXT)
Tie everything together:
- Extract PR metadata from webhook
- Call RetrievalService
- Call RAGPromptService
- Send to Claude
- Store findings

**Status:** Ready to implement. All dependencies complete.

---

### Phase 11: Hybrid Retrieval (FUTURE)
**Not yet implemented.** Consider for v2.

Combine vector + keyword search:
- Vector search: semantic similarity ("updateSession" → finds related session code)
- Keyword search: exact identifiers ("getUserById" → finds "getUserById" exactly)
- Merge results + rerank by relevance

```
Query: "getUserById"
Vector: finds [SessionService, AuthGuard, ...]  (somewhat related)
Keyword: finds [getUserById, getUser, findById]  (exact match!)
Merged: Rank exact matches higher, keep related ones
Result: More precise context
```

**Why:** Hybrid catches both semantic relevance AND exact identifier matches.

**When:** After Phase 10 is tested and working. Vector-only is good enough for v1.

---

## Summary

| Phase | Component | Status | Purpose |
|-------|-----------|--------|---------|
| 7 | RetrievalService | ✅ | Smart PR-aware queries |
| 8 | RAGPromptService | ✅ | Format context for Claude |
| 9 | Commit filtering | ✅ | Prevent stale code reviews |
| 10 | ReviewProcessor | ⏳ | E2E orchestration |
| 11 | Hybrid retrieval | 🔮 | Vector + keyword search |

---

## What "Commit-Aware" Means (Phase 9)

Every chunk in the database has metadata:
```
{
  content: "...",
  embedding: [...],
  metadata: { symbolName, symbolType },
  document: {
    commitSha: "abc123",  // ← THE KEY
    branch: "main"
  }
}
```

When retrieving for a PR:
```typescript
await search.searchSimilarCode(query, repo, {
  commitSha: prBaseSha  // ← FILTER HERE
});
```

SQL:
```sql
WHERE rd."commitSha" = $1  -- Only chunks from this commit
  AND dc.embedding <=> query_vector
```

Result: Code as it was at that commit, not a random mix.

---

## Why This Order?

1. **Phase 7 (Smart Queries)**: Without good queries, you get irrelevant results
2. **Phase 8 (Formatting)**: Without metadata, Claude can't cite findings
3. **Phase 9 (Commit Tracking)**: Without commit filtering, findings are stale
4. **Phase 10 (Integration)**: All pieces now work together
5. **Phase 11 (Hybrid)**: Optimization when basic version is proven

Each phase builds on the previous. Phase 10 proves the concept. Phase 11 improves precision.

---

## Files Changed (Phases 7-9)

```
apps/api/src/modules/
├── search/
│   ├── retrieval.service.ts      (NEW - Phase 7)
│   ├── search.service.ts         (UPDATED - Phase 9: commit filtering)
│   └── search.module.ts          (UPDATED)
├── ai/
│   ├── rag-prompt.service.ts     (NEW - Phase 8)
│   └── ai.module.ts              (UPDATED)
└── ingestion/
    (Already complete - Phase 4)
```

---

## Next Action: Phase 10

Update `ReviewProcessor` to use all three services:

```typescript
// In apps/worker/src/review-processor.ts

const retrieval = new RetrievalService(search, prisma);
const ragPrompt = new RAGPromptService();

async processReview(pr: PullRequest) {
  // 1. Retrieve context at PR's base commit
  const context = await retrieval.retrieveRelevantContext(
    pr.repository.id,
    pr.changed_files,
    { commitSha: pr.base.sha }  // Phase 9
  );

  // 2. Build enhanced prompt
  const prompt = ragPrompt.buildCodeReviewPrompt({
    diff: pr.diff,
    retrievedContext: context,    // Phase 8
    repositoryName: pr.repository.name,
    prTitle: pr.title,
    baseSha: pr.base.sha,
    headSha: pr.head.sha
  });

  // 3. Get Claude review
  const review = await claude.messages.create({
    model: "claude-opus-5",
    messages: [{ role: "user", content: prompt }]
  });

  // 4. Store findings
  return storeFindings(review, pr);
}
```

---

## Document Updates

Updated documentation to reflect this naming:
- `PHASE_9_IMPLEMENTATION.md` → Commit-aware metadata & filtering
- `RAG_ARCHITECTURE_SUMMARY.md` → Complete system with all 3 phases
- `RAG_QUICK_REFERENCE.md` → Developer lookup

All refer to Phases 7-9 as complete, Phase 10 as next.

