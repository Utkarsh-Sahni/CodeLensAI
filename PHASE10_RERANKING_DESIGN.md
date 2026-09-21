# Phase 10: Reranking Design (Not Yet Implemented)

## Problem

Current retrieval returns **20 chunks**, but optimal prompt includes **5-8 chunks**.

```
SearchService output:     RetrievalContext[] (20 items)
Ideal prompt input:       RetrievalContext[] (5-8 items)
Current behavior:         Send all 20 ❌
```

**Why this matters:**
- Token budget: 20 chunks might be 5000+ tokens; 5-8 chunks = 1000-2000
- Signal-to-noise: More irrelevant code = harder for Claude to focus
- Cost: Fewer tokens = lower API cost
- Quality: Less noise = more accurate findings

## Solution: Reranking

After vector search returns top-K results, filter to top-N with a reranking pass.

```
Top 20 chunks (by vector similarity)
    ↓
Reranker (evaluate actual relevance)
    ↓
Top 5-8 chunks (most relevant)
    ↓
RAGPromptService
    ↓
Claude
```

## Design Options

### Option 1: Simple (Use Existing Scores)
**Implementation:** Just take top 5-8 from vector search output (already ranked by similarity).

```typescript
async rerank(chunks: RetrievalContext[], limit: number = 8): Promise<RetrievalContext[]> {
  return chunks.slice(0, limit);
}
```

**Pros:**
- ✅ Zero overhead (no extra calls)
- ✅ Works if vector similarity is good
- ✅ Simple to implement

**Cons:**
- ❌ No smarter filtering
- ❌ Might miss relevant chunks if they rank 9-20
- ❌ Doesn't consider PR context

**When to use:** Quick start. Test if vector similarity alone is enough.

---

### Option 2: Heuristic Reranking
**Implementation:** Use multiple signals to rescore chunks.

```typescript
interface RerankSignals {
  vectorScore: number;           // 0-1 (from vector search)
  fileRelevance: number;         // 0-1 (file in changed files?)
  symbolRelevance: number;       // 0-1 (symbol called in changed code?)
  recency: number;               // 0-1 (recent commit?)
}

function rerankScore(chunk, pr): number {
  return (
    0.5 * chunk.vectorScore +        // Primary signal
    0.2 * fileRelevance(chunk, pr) +   // File proximity
    0.2 * symbolRelevance(chunk, pr) + // Called by PR?
    0.1 * recency(chunk)               // Recent code?
  );
}
```

**Pros:**
- ✅ Considers multiple signals
- ✅ No extra API calls
- ✅ Can boost files/symbols mentioned in PR

**Cons:**
- ⚠️ Requires tuning weights
- ⚠️ Heuristics might be wrong
- ❌ Still no "semantic relevance to PR" check

**When to use:** If vector similarity alone isn't good enough. Cheap to try.

---

### Option 3: Cross-Encoder Reranking
**Implementation:** Use a specialized reranking model to score chunks against PR.

```typescript
async rerank(
  chunks: RetrievalContext[],
  pr: { diff: string; title: string },
  limit: number = 8
): Promise<RetrievalContext[]> {
  // Call cross-encoder model
  const scores = await crossEncoder.score(
    chunks.map(c => c.content),
    [pr.diff, pr.title].join('\n')
  );
  
  // Sort by cross-encoder score, take top-N
  return chunks
    .map((chunk, i) => ({ chunk, score: scores[i] }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(x => x.chunk);
}
```

**Pros:**
- ✅ Semantic relevance to PR (not just code)
- ✅ Can catch subtle connections
- ✅ State-of-the-art approach

**Cons:**
- ❌ Extra API call (slower, more cost)
- ❌ Adds latency to review processing
- ❌ Requires choosing/maintaining a model

**When to use:** After Phase 10 is proven working. For production quality.

---

## Current State (Phase 9)

```typescript
// retrieval.service.ts
async retrieveRelevantContext(
  repositoryId: string,
  changedFiles: ChangedFile[],
  options?: RetrievalOptions
): Promise<RetrievalContext[]> {
  // ... query generation ...
  
  const allResults = new Map<string, RetrievalContext>();
  for (const query of retrievalQueries) {
    const results = await this.search.searchSimilarCode(query, repositoryId, {
      limit: 10,  // Per query
      commitSha: options?.commitSha
    });
    // ... merge & deduplicate ...
  }
  
  // Current: return ALL deduplicated results (could be 20+)
  return Array.from(allResults.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);  // limit defaults to 20
}
```

**No reranking yet.** Returns whatever similarity search finds.

---

## Phase 10 Integration Point

Add reranking **after** retrieval, **before** prompt building:

```typescript
// In ReviewProcessor (Phase 10):
const retrieved = await retrieval.retrieveRelevantContext(
  repositoryId,
  changedFiles,
  { commitSha: baseSha }
);
// Retrieved: 20 chunks

const reranked = await reranker.rerank(
  retrieved,
  { diff, title, baseSha }  // NEW
);
// Reranked: 5-8 chunks

const prompt = ragPrompt.buildCodeReviewPrompt({
  diff,
  retrievedContext: reranked,  // Use reranked, not all
  ...
});
```

---

## Recommendation for Phase 10

**Start with Option 1 (Simple)** because:

1. **Vector search already ranks by similarity** — top-8 probably good
2. **Prove the concept first** — does RAG help at all?
3. **Measure before optimizing** — see if reranking is needed
4. **Can upgrade later** — Option 1 → Option 2 is trivial

**Then measure:**
- Do findings cite chunks from top-8? (If yes, reranking helps. If no, vector similarity is good enough.)
- Are findings more accurate than without context? (If yes, RAG works. If no, investigate retrieval.)

**Only upgrade to Option 2 or 3 if:**
- Phase 10 tests show some high-relevance chunks rank below 8
- Claude sometimes ignores retrieved context
- Want to reduce token usage further

---

## Questions for Phase 10 Implementation

When you're ready to implement Phase 10 (ReviewProcessor integration), you'll decide:

1. **Reranking strategy?**
   - Option 1: Simple (just slice top-8)
   - Option 2: Heuristic (multi-signal scoring)
   - Option 3: Cross-encoder (LLM-based)

2. **Limit?**
   - How many chunks to keep? (5, 8, 10?)
   - Different for different PR sizes?

3. **Feedback loop?**
   - Measure which chunks Claude uses
   - Adjust reranking if needed

---

## Files to Create/Update (Phase 10)

```
apps/api/src/modules/
├── search/
│   ├── reranker.service.ts      (NEW - if using Option 2+)
│   └── search.module.ts         (UPDATED - export RerankerService)
└── worker/
    └── review-processor.ts      (UPDATED - call reranker before RAG)
```

---

## Status

**Phase 10:** Design complete, implementation pending.

**Decision point:** Will be at Phase 10 implementation time.
- Default to Option 1 (Simple) for now
- Measure and upgrade if needed
