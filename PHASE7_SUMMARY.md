# Phase 7: PR-Aware Context Retrieval ✅

## What Was Built

**RetrievalService** - A new service that intelligently retrieves code context for PR reviews using vector search.

### File Created
- `apps/api/src/modules/search/retrieval.service.ts` (150 lines)

### Interfaces
```typescript
// Input: What changed in the PR
ChangedFile {
  path: string
  status: 'added' | 'modified' | 'deleted'
  hunks: {...}  // line changes
}

// Output: Relevant code chunks, ranked by similarity
RetrievalContext {
  path: string
  content: string
  score: number  // 0-1 similarity
  startLine: number
  endLine: number
  symbolName?: string
  symbolType?: string
}
```

## Key Methods

### `retrieveRelevantContext(repositoryId, changedFiles, limit=20)`
Main method that:
1. Analyzes PR changes
2. Generates smart queries from:
   - Function/method names in diffs
   - Domain keywords (auth, session, user, etc.)
   - File type patterns
3. Searches pgvector for each query
4. Deduplicates and ranks by similarity
5. Returns top 20 most relevant chunks

### `generateRetrievalQueries(changedFiles)`
Private method that extracts queries from PR changes:
- **File path patterns**: `"auth module implementation"` from `auth/session.service.ts`
- **Function names**: Regex extraction from diffs
- **Keywords**: Domain-specific terms (auth, token, validate, etc.)
- **File type patterns**: Additional context based on `.service.ts`, `.controller.ts`, etc.

## Example Flow

```
PR changes src/auth/session.service.ts:

→ RetrievalService.generateRetrievalQueries()
  Generates: ["auth module", "SessionService", "session token validation", ...]

→ SearchService.searchSimilarCode() (pgvector)
  For each query, get top 10 results

→ Deduplicate and rank
  Keep highest scoring result per code location

→ Return top 20 chunks with metadata
  [
    { path: "src/auth/session.guard.ts", score: 0.92, ... },
    { path: "src/auth/auth.controller.ts", score: 0.87, ... },
    ...
  ]

→ Pass to ReviewProcessor
  Claude now reviews PR with full context
```

## Integration Point

This is ready to be used in the review pipeline:

```typescript
// In ReviewProcessor or new ReviewWithContextProcessor:

const retrieval = this.retrieval; // injected
const context = await retrieval.retrieveRelevantContext(
  repositoryId,
  changedFiles,  // extracted from PR diff
  diffContent,
  20  // get top 20 chunks
);

// Pass to Claude:
const review = await this.ai.generateReview({
  diff: diffContent,
  context: context,  // ← NEW: RAG-enhanced context
  repository: repoName
});
```

## Benefits

✅ **PR-Aware**: Retrieves context for what actually changed
✅ **Smart Queries**: Extracts function names, keywords from diffs
✅ **Ranked Results**: Returns most relevant chunks first
✅ **Deduplication**: Avoids returning same code twice
✅ **Metadata**: Includes symbols and line numbers for better context
✅ **Metrics**: Logs what was retrieved and similarity scores

## Status

- ✅ RetrievalService implemented
- ✅ Code compiles and builds successfully
- ✅ Module exported from SearchModule
- ✅ Documentation complete

## Next Steps

To fully integrate with reviews:

1. Create `ReviewWithContextProcessor` that uses RetrievalService
2. Extract changed files from PR diff
3. Call `retrieveRelevantContext()`
4. Enhance Claude prompt with retrieved context
5. Update review findings to cite related code

This completes the RAG foundation. Reviews will now have codebase context! 🚀
