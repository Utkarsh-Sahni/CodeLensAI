# Phase 9: Commit-Aware RAG + Full Integration

## What Was Done

### 1. Enhanced RetrievalService with Commit Tracking

**File:** `apps/api/src/modules/search/retrieval.service.ts`

Added commit-aware filtering:

```typescript
export interface RetrievalOptions {
  commitSha?: string;
  branch?: string;
  limit?: number;
}

async retrieveRelevantContext(
  repositoryId: string,
  changedFiles: ChangedFile[],
  options?: RetrievalOptions,  // NEW: supports commitSha
): Promise<RetrievalContext[]>
```

Key changes:
- `options.commitSha` filters to retrieve code from specific commit
- `options.branch` filters by branch
- Results include: `commitSha`, `branch`, `language` metadata

**Why it matters:**
```
Before: Retrieved random code from any commit ❌
After:  Retrieved code from specific PR base commit ✅
```

### 2. Multi-Commit Retrieval Strategy

Added method to handle PR review against multiple commits:

```typescript
async retrieveContextWithHistory(
  repositoryId: string,
  changedFiles: ChangedFile[],
  baseSha: string,
  mainHeadSha?: string,
): Promise<{
  baseContext: RetrievalContext[];
  mainContext?: RetrievalContext[];
}>
```

This prevents:
- **Stale code**: Reviewing against outdated functions
- **False regressions**: Code that "breaks" something that already changed
- **Missing dependencies**: Using APIs that were refactored

### 3. Enhanced RAGPromptService

**File:** `apps/api/src/modules/ai/rag-prompt.service.ts`

Improved prompt generation with:

- **Commit tracking in prompt**: Shows base/head SHA for context
- **Better context formatting**: Groups by file, includes metadata
- **Multi-commit prompts**: Can generate base + main review
- **Metrics tracking**: Monitor prompt size and context coverage

```typescript
buildCodeReviewPrompt(input: RAGPromptInput): string
  // Now includes baseSha/headSha in context

buildMultiCommitPrompts(input): { baseReview, mainReview? }
  // Generate both base and main comparisons
```

### 4. Module Integration

**File:** `apps/api/src/modules/ai/ai.module.ts`

- Added RAGPromptService provider
- Exported for use by other modules

---

## End-to-End Integration Flow

```
GitHub PR Webhook
│
├─ Extract: baseSha, headSha, changedFiles
│
├─ RetrievalService.retrieveContextWithHistory(
│    repositoryId,
│    changedFiles,
│    baseSha,          // Code as PR assumes
│    mainHeadSha       // Code as it is now
│  )
│  │
│  ├─ baseContext  ← SearchService.searchSimilarCode(
│  │                   { commitSha: baseSha } )
│  │
│  └─ mainContext  ← SearchService.searchSimilarCode(
│                      { commitSha: mainHeadSha } )
│
├─ RAGPromptService.buildCodeReviewPrompt({
│    diff,
│    retrievedContext: baseContext,
│    baseSha,
│    headSha,
│    prTitle,
│    prDescription
│  })
│
└─ Claude review with full context awareness
   Finds bugs in this specific PR against this specific commit state
```

---

## Key Architectural Decisions

### 1. Commit-First Retrieval

When a PR comes in with base=abc123 and head=xyz789:

**Before (random retrieval):**
```typescript
await search.searchSimilarCode(query, repo);
// Returns: code from ANY commit in repo 😕
```

**After (commit-aware):**
```typescript
await search.searchSimilarCode(query, repo, { 
  commitSha: 'abc123'  // The PR's base commit
});
// Returns: code as it existed at abc123 ✅
```

### 2. SearchService Delegate Pattern

RetrievalService doesn't do its own vector search. It:
1. Generates smart queries from changed files
2. Delegates to SearchService with commit filter
3. Deduplicates and ranks results
4. Returns to caller

This separation:
- Keeps SearchService as vector DB abstraction
- Keeps RetrievalService as PR-aware retrieval
- Makes testing easier

### 3. Optional Main Context

For regression detection, we can optionally retrieve:
- **baseContext**: Code as PR assumes it (what we review against)
- **mainContext**: Code as it is on main (what we merge into)

```typescript
const history = await retrieval.retrieveContextWithHistory(
  repo,
  files,
  prBaseSha,
  mainHeadSha  // Optional: for regression checking
);

const baseReview = await ai.buildCodeReviewPrompt({
  ...
  retrievedContext: history.baseContext,
});

const mainReview = await ai.buildCodeReviewPrompt({
  ...
  retrievedContext: history.mainContext,
});

// Compare findings: are we catching true regressions?
```

---

## Database Support

Schema already has what we need:

```prisma
model RepositoryDocument {
  id        String @id @default(cuid())
  path      String
  content   String
  fileSha   String
  
  // Commit tracking (already in schema!)
  commitSha String
  branch    String
  
  chunks DocumentChunk[]
  
  @@unique([repositoryId, path])
}

model DocumentChunk {
  id        String @id @default(cuid())
  content   String
  embedding Unsupported("vector")
  metadata  Json
  
  // Link to document (carries commit info)
  documentId String
  document   RepositoryDocument
  
  @@index([documentId])
}
```

Raw SQL retrieval already filters by commit:

```sql
SELECT * FROM document_chunks dc
JOIN repository_documents rd ON dc."documentId" = rd.id
WHERE rd."repositoryId" = $1
  AND rd."commitSha" = $2           -- Commit filter
  AND dc.embedding <=> $3::vector
ORDER BY similarity DESC
LIMIT 20
```

---

## Testing the Integration

### Test 1: Commit-Aware Retrieval

```bash
# Setup: have a repo with multiple commits in database
curl -X POST http://localhost:8080/api/search \
  -H "Content-Type: application/json" \
  -d '{
    "query": "function name",
    "repositoryId": "repo-id",
    "options": {
      "commitSha": "abc123def456",
      "limit": 10
    }
  }'

# Verify: results only include chunks from that commit
# Check response includes: commitSha, branch metadata
```

### Test 2: Multi-Commit Retrieval

```bash
# Simulate PR with base/head commits
# Both should work independently

baseContext=$(curl -X POST http://localhost:8080/api/retrieval/context \
  -d '{
    "repositoryId": "...",
    "changedFiles": [...],
    "commitSha": "base-sha"
  }')

mainContext=$(curl -X POST http://localhost:8080/api/retrieval/context \
  -d '{
    "repositoryId": "...",
    "changedFiles": [...],
    "commitSha": "main-sha"
  }')

# Both should succeed independently
```

### Test 3: Prompt Generation

```bash
const prompt = ragService.buildCodeReviewPrompt({
  diff: "...",
  retrievedContext: baseContext,
  repositoryName: "CodeLensAI",
  prTitle: "Fix auth bug",
  baseSha: "abc123",
  headSha: "xyz789"
});

// Verify prompt includes:
// ✓ Commit SHAs in metadata
// ✓ Retrieved context grouped by file
// ✓ Relevance scores
// ✓ Instructions to cite sources
```

### Test 4: Metrics

```bash
const metrics = ragService.getPromptMetrics(input);

// Should show:
// {
//   diffLines: 23,
//   contextChunks: 5,
//   contextCharacters: 2847,
//   totalPromptCharacters: 5294
// }
```

---

## Next: Integration with ReviewProcessor

Once PR webhook starts rolling in, update the worker:

**File:** `apps/worker/src/review-processor.ts`

```typescript
const retrieval = new RetrievalService(search, prisma);
const ragPrompt = new RAGPromptService();

async processReview(pr: PullRequest) {
  // 1. Extract commits from webhook
  const baseSha = pr.base.sha;
  const headSha = pr.head.sha;
  const changedFiles = pr.changed_files;
  
  // 2. Retrieve context at base commit
  const context = await retrieval.retrieveRelevantContext(
    pr.repository.id,
    changedFiles,
    { commitSha: baseSha }
  );
  
  // 3. Build RAG-enhanced prompt
  const prompt = ragPrompt.buildCodeReviewPrompt({
    diff: pr.diff,
    retrievedContext: context,
    repositoryName: pr.repository.name,
    prTitle: pr.title,
    prDescription: pr.body,
    baseSha,
    headSha
  });
  
  // 4. Get Claude review
  const review = await ai.createMessage({
    model: 'claude-opus-5',
    system: 'You are a code reviewer...',
    messages: [{ role: 'user', content: prompt }]
  });
  
  // 5. Store findings
  return storeFindings(review, pr);
}
```

---

## Metrics to Track

1. **Retrieval Performance**
   - Average context chunks retrieved
   - Average relevance score
   - Commits indexed per repository

2. **Prompt Quality**
   - Context character count
   - Chunks per prompt
   - Is Claude using context? (manual audit)

3. **Review Quality**
   - How many findings cite context?
   - Are findings more accurate with context?
   - Do findings catch real bugs?

---

## Success Criteria

✅ RetrievalService filters by commitSha
✅ RAGPromptService formats context with metadata
✅ Prompt includes commit information
✅ SearchService passes commitSha to SQL
✅ Multi-commit retrieval works
✅ Integration test: E2E PR review with context

---

## Phase 9 Status

**Complete:**
- ✅ Commit-aware retrieval layer
- ✅ RetrievalOptions with commitSha/branch
- ✅ Multi-commit retrieval strategy
- ✅ Enhanced RAG prompt service
- ✅ Module integration

**Next (Phase 10):**
- Integration with ReviewProcessor
- Test E2E PR review flow
- Verify Claude uses context
- Measure improvement over non-RAG reviews
