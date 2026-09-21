# RAG System Quick Reference (Phases 7-9)

## The Three Layers

### Layer 1: Retrieval (SearchService + RetrievalService)
**What:** Find relevant code from repository
**How:** Vector similarity search filtered by commit/branch
**File:** `apps/api/src/modules/search/`

```typescript
// Step 1: Search with commit filtering
const results = await search.searchSimilarCode(
  "updateSession",
  repositoryId,
  { commitSha: prBaseSha }  // Get code from PR's base
);

// Step 2: Intelligent PR-aware queries
const context = await retrieval.retrieveRelevantContext(
  repositoryId,
  changedFiles,  // Files changed in PR
  { commitSha: prBaseSha }
);
```

### Layer 2: Prompt Enhancement (RAGPromptService)
**What:** Format context + diff for Claude
**How:** Group by file, add metadata, include instructions
**File:** `apps/api/src/modules/ai/rag-prompt.service.ts`

```typescript
const prompt = ragService.buildCodeReviewPrompt({
  diff: "...",
  retrievedContext: context,
  repositoryName: "CodeLensAI",
  prTitle: "Fix auth bug",
  baseSha: "abc123",  // Show in context
  headSha: "xyz789"
});
// Claude gets both diff + related code
```

### Layer 3: Integration (ReviewProcessor)
**What:** Orchestrate retrieval → prompt → Claude
**How:** Extract PR metadata → retrieve → prompt → review
**File:** `apps/worker/src/review-processor.ts` (next phase)

---

## Key Concepts

### Commit-Aware Retrieval (Phase 9)

**Problem:** Without commit tracking, RAG retrieves stale code
```
Monday: Commit A → index UserService v1
Tuesday: Commit B → UserService changed
Review PR at: base=A, head=B
Query: "UserService"
Result: v1? v2? Unknown! ❌
```

**Solution:** Filter by commitSha
```typescript
// Retrieve code as it was at commit A
const context = await search.searchSimilarCode(query, repo, {
  commitSha: 'A'  // Specific commit
});
// Result: v1 ✅
```

### Multi-Commit Strategy

For regression detection:
```typescript
// What PR assumes exists
const baseContext = await retrieval.retrieveRelevantContext(
  repo, files, { commitSha: baseSha }
);

// What it merges into (for regressions)
const mainContext = await retrieval.retrieveRelevantContext(
  repo, files, { commitSha: mainHeadSha }
);

// Review against both
const baseReview = buildPrompt(diff, baseContext);
const mainReview = buildPrompt(diff, mainContext);
```

---

## Usage Examples

### Example 1: Simple PR Review with Context

```typescript
// In worker/review-processor.ts
const pr = event.pull_request;

// 1. Retrieve context at PR's base commit
const context = await retrieval.retrieveRelevantContext(
  pr.repository.id,
  pr.changed_files,
  { commitSha: pr.base.sha }
);

// 2. Build RAG prompt
const prompt = ragService.buildCodeReviewPrompt({
  diff: pr.diff,
  retrievedContext: context,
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
```

### Example 2: Testing RAG Impact

```typescript
// Compare with vs without context
const { withContext, withoutContext } = 
  ragService.buildDebugPrompt(input);

const reviewWithRAG = await claude.review(withContext);
const reviewWithout = await claude.review(withoutContext);

// Did context help? Check if:
// - Same bugs found? (robustness)
// - More specific findings? (precision)
// - Better accuracy? (manual audit)
```

### Example 3: Retrieving Code History

```typescript
// Get code as it existed at different points
const { baseContext, mainContext } = 
  await retrieval.retrieveContextWithHistory(
    repositoryId,
    changedFiles,
    baseSha,
    mainHeadSha
  );

// Verify: are we reviewing against right code?
console.log("Base context chunks:", baseContext.length);
console.log("Main context chunks:", mainContext.length);
console.log("Average relevance:", 
  baseContext.reduce((s,c) => s + c.score, 0) / baseContext.length
);
```

---

## File Structure

```
apps/api/src/modules/
├── search/
│   ├── search.service.ts          ← Vector search + filtering
│   ├── retrieval.service.ts       ← PR-aware retrieval
│   └── search.module.ts           ← Exports both
│
├── ai/
│   ├── rag-prompt.service.ts      ← Format context for Claude
│   └── ai.module.ts               ← Module setup
│
└── ingestion/
    └── services/
        ├── chunk-embedder.ts      ← Generate embeddings
        └── chunking.service.ts    ← Split code into chunks
```

---

## Data Flow: From Repository to Claude

```
GitHub Repository
    ↓
FileReaderService (fetch files)
    ↓
ChunkingService (split into chunks)
    ↓
ChunkEmbedderService (generate embeddings)
    ↓
PostgreSQL + pgvector
  document_chunks table
  (content + embedding + metadata)
    ↓
PR Webhook arrives
    ↓
RetrievalService.retrieveRelevantContext(
  changedFiles,
  commitSha: prBaseSha  ← KEY: only get code from this commit
)
    ↓
SearchService.searchSimilarCode(
  query,
  { commitSha, limit }  ← Passes to raw SQL
)
    ↓
Raw SQL:
  SELECT * FROM document_chunks dc
  JOIN repository_documents rd
  WHERE rd.commitSha = $1  ← COMMIT FILTER
    AND dc.embedding <=> query
    ↓
RetrievalContext[] (ranked results)
    ↓
RAGPromptService.buildCodeReviewPrompt(
  diff + context
)
    ↓
Enhanced Prompt (diff + related code)
    ↓
Claude with full context awareness
    ↓
Findings that reference specific code locations
```

---

## Common Queries

### "Where is vector search implemented?"
`SearchService.searchSimilarCode()` - uses raw SQL with pgvector

### "How does commit tracking work?"
`RetrievalService` passes `commitSha` to `SearchService`, which adds SQL filter

### "How does Claude see context?"
`RAGPromptService` formats retrieved chunks + metadata into prompt text

### "What if no context is found?"
Prompt still works but tells Claude: "No context available - review diff alone"

### "Can I retrieve from multiple commits?"
Yes: `retrieveContextWithHistory(base, head)` returns both

### "How do I test this works?"
Use `buildDebugPrompt()` to get with/without context versions

---

## Success Indicators

✅ Retrieval includes commit metadata
✅ Prompt shows context grouped by file
✅ SearchService SQL filters by commitSha
✅ Claude citations match provided context
✅ Test: context + diff → better findings

---

## Common Issues & Fixes

| Issue | Root Cause | Fix |
|-------|-----------|-----|
| No results returned | CommitSha not in DB | Check ingestion stored correct SHA |
| Stale code in results | No commit filter | Pass `{ commitSha }` to search |
| Context missing from prompt | Empty RetrievalContext[] | Check query extraction logic |
| Claude doesn't use context | Prompt format wrong | Verify sections clearly labeled |

---

## Phase Checklist

- [x] Phase 7: PR-Aware Retrieval (query generation from diffs)
- [x] Phase 8: RAG Prompt Enhancement (context formatting)
- [x] Phase 9: Commit Tracking (commitSha filtering)
- [ ] Phase 10: Integration (ReviewProcessor + end-to-end)
- [ ] Phase 11: Testing & Metrics (verify RAG effectiveness)
