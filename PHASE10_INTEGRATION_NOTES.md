# Phase 10 Implementation: ReviewProcessor RAG Integration

## Current Status

✅ **Code integrated and compiles**  
✅ **RAG workflow documented in processReview()**  
✅ **Placeholder implementations in place**  
❌ **RAG services not yet wired** (architectural decision)

---

## What Was Implemented

Updated `apps/worker/src/review-processor.ts` to add RAG flow:

### Flow (5 Steps)

1. **Extract PR metadata** (baseSha, headSha, changed files)
2. **Retrieve context** at PR's base commit (Phase 7-9)
3. **Build RAG prompt** with retrieved context (Phase 8)
4. **Call Claude** with enhanced prompt (Opus 5)
5. **Parse & store findings** (same as before)

### Code Changes

```typescript
// Step 1: Extract
const changedFiles = extractChangedFiles(diff);

// Step 2: Retrieve (TODO: integrate with RetrievalService)
let retrievedContext = [];
// await retrievalService.retrieveRelevantContext(...)

// Step 3: Build prompt
const prompt = buildRAGPrompt({
  diff,
  retrievedContext,
  repositoryName: repo.fullName,
  baseSha: pr.baseSha,
  headSha: pr.headSha
});

// Step 4: Call Claude
const message = await claude.messages.create({
  model: 'claude-opus-5',
  system: 'You are an expert code reviewer...',
  messages: [{ role: 'user', content: prompt }]
});

// Step 5: Parse & store (unchanged)
const findings = parseFindingsFromResponse(responseText);
```

### Helper Functions Added

1. **`buildRAGPrompt()`** — Build enhanced prompt with context
   - Groups chunks by file path
   - Includes metadata (symbols, line numbers, relevance)
   - Formats for Claude with review instructions

2. **`getPromptMetrics()`** — Calculate prompt size
   - Diff lines, context chunks, characters
   - Total prompt size for monitoring

3. **`extractChangedFiles()`** — Parse diff headers
   - Extracts file paths from git diff format
   - Returns status (added/modified/deleted)

4. **`fetchPRDiff()`** — Placeholder diff fetcher
   - Currently returns mock data
   - In production: call GitHub API

---

## Architectural Decision: Service Integration

### Problem
Worker can't import from API (separate packages, circular dependency risk).

### Solution: Three Options

#### Option 1: Move RAG Services to Shared Package (Recommended)

```
apps/api/src/modules/
├── search/
│   ├── retrieval.service.ts
│   └── search.service.ts

↓ Move to:

packages/rag/
├── src/
│   ├── retrieval.service.ts
│   ├── search.service.ts
│   └── rag-prompt.service.ts

Then both worker and API import from @codelens-ai/rag
```

**Pros:**
- ✅ Clean separation
- ✅ Reusable in other services
- ✅ No circular dependencies

**Cons:**
- ⚠️ Requires package restructuring

**Effort:** ~30 min

---

#### Option 2: HTTP Endpoints (Current Interim Solution)

Worker calls RAG endpoints on API via HTTP.

```typescript
// Worker calls API endpoints
const context = await fetch(
  `http://localhost:8080/api/repositories/${repo.id}/retrieval/context`,
  {
    method: 'POST',
    body: JSON.stringify({
      changedFiles,
      commitSha: pr.baseSha
    })
  }
).then(r => r.json());
```

**Pros:**
- ✅ No code reorganization needed
- ✅ Works with existing architecture

**Cons:**
- ⚠️ Network overhead
- ⚠️ Need new API endpoints

**Effort:** ~45 min (create endpoints + call from worker)

---

#### Option 3: Lazy Load Services (Complex)

Load services dynamically after API initializes.

**Pros:**
- ✅ No restructuring needed

**Cons:**
- ❌ Complex, error-prone
- ❌ Hard to test

**Not recommended**

---

## Next Steps

### Immediate (Make RAG Work)

Pick one option above:

**If choosing Option 1 (Recommended):**
1. Create `packages/rag/` with RAG services
2. Update imports in API: `from '@codelens-ai/rag'`
3. Update imports in Worker: `from '@codelens-ai/rag'`
4. Test end-to-end

**If choosing Option 2:**
1. Create RAG endpoints in API:
   - `POST /api/retrieval/context` (Phase 7-9)
   - `POST /api/rag/prompt` (Phase 8)
2. Call from worker via HTTP
3. Test end-to-end

**If neither:** Use current placeholders, retrieve `[]` and test without context

### Testing After Integration

```bash
# 1. Process a real PR
curl -X POST http://localhost:8080/api/repositories/:id/reviews

# 2. Check logs for RAG flow
# Should see: "[RAG] Retrieved X chunks"
#            "[RAG] Prompt: Y diff lines, Z context chunks"

# 3. Verify findings include context citations
# Look for: "See line N in file.ts"
```

---

## Metrics to Monitor

After RAG is wired:

1. **Context retrieval**
   - How many chunks retrieved?
   - Average relevance score?
   - Latency?

2. **Prompt quality**
   - Context characters vs diff characters?
   - Any patterns in what context gets used?

3. **Finding quality**
   - Are findings citing context?
   - More specific line numbers?
   - Better accuracy (manual audit)?

---

## Code Status

| Component | Status | File |
|-----------|--------|------|
| **RAG flow** | ✅ Implemented | `review-processor.ts` |
| **RAG services** | ⏳ Need integration | `search/retrieval.service.ts`, `ai/rag-prompt.service.ts` |
| **Helper functions** | ✅ Complete | `review-processor.ts` |
| **Type checking** | ✅ Passes | API compiles |
| **E2E test** | ❌ Not yet run | Need to wire services |

---

## Files Modified

- `apps/worker/src/review-processor.ts` (+180 lines)
  - RAG-enhanced processReview() flow
  - RAG helper functions
  - Comments indicating integration points

---

## Notes for Future Dev

- RAG services are in API, not Worker (architectural limitation)
- Three integration patterns documented above
- Current code uses placeholders (retrievedContext = [])
- Can test without full RAG integration (Claude reviews diff only)
- Once RAG is wired, monitoring metrics are important

---

## What's Ready to Test

✅ Worker can process reviews with RAG flow (no context yet)
✅ Prompts include commit metadata (baseSha, headSha)
✅ Claude gets enhanced instructions about context
✅ Findings parse and store the same way

## What Needs Work

⚠️ Actually retrieve context (need service integration)
⚠️ Create RAG endpoints (if using Option 2)
⚠️ Test with real context
⚠️ Monitor quality improvements

---

## Recommendation

**Do Option 1 (move to shared package):**
- Cleaner architecture long-term
- Both API and Worker can import
- Better testability
- ~30 min effort

Then wire the integration and test end-to-end.
