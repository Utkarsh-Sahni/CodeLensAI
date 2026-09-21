# Phase 7: PR-Aware Context Retrieval

## The Problem

Your old review flow was:

```
PR → diff → random repo chunks → LLM review
```

This doesn't work well because:
- Retrieved chunks might be unrelated
- No context about what changed
- LLM has to infer relevance

## The Solution

New flow with RetrievalService:

```
PR diff → parse changed files → generate queries → vector search → ranked context → LLM review
```

## RetrievalService

Location: `apps/api/src/modules/search/retrieval.service.ts`

### How it works

1. **Analyze PR changes**
   - Identify which files changed
   - Extract function/method names
   - Detect domain keywords (auth, user, session, etc.)

2. **Generate smart queries**
   ```typescript
   For changed file: src/auth/session.service.ts
   
   Generated queries:
   - "auth module implementation"
   - "SessionService"  (extracted function name)
   - "session token validation"  (extracted keywords)
   - "authentication authorization session"  (file-type pattern)
   ```

3. **Execute vector search**
   - Run each query against pgvector
   - Get ranked results
   - Deduplicate and merge

4. **Return ranked context**
   ```typescript
   [
     {
       path: "src/auth/session.guard.ts",
       content: "export class SessionGuard...",
       score: 0.92,
       startLine: 10,
       endLine: 45,
       symbolName: "SessionGuard",
       symbolType: "class"
     },
     ...more results ranked by similarity
   ]
   ```

## Example Usage

```typescript
const retrieval = new RetrievalService(searchService, prisma);

// When a PR comes in with these changes:
const changedFiles = [
  {
    path: 'src/auth/session.service.ts',
    status: 'modified',
    hunks: [
      {
        oldStart: 42,
        oldLines: 10,
        newStart: 42,
        newLines: 15,
        content: 'async validateSession(token: string) { ... }'
      }
    ]
  }
];

// Get relevant context for review
const context = await retrieval.retrieveRelevantContext(
  repositoryId,
  changedFiles,
  diffContent,
  limit: 20  // Top 20 most relevant chunks
);

// Pass to Claude for review
const review = await claudeReviewService.review({
  diff: diffContent,
  context: context,  // ← RAG-enhanced context
  repository: repoName
});
```

## Key Differences from Random Search

### ❌ Bad: Random Retrieval
```
Query: "session" → get top 20 chunks mentioning session
Result: Gets every session-related code, many irrelevant to this PR
```

### ✅ Good: PR-Aware Retrieval
```
Changed: src/auth/session.service.ts (method validateSession)
Generated queries:
  1. "auth module" → session.guard.ts (guards validate sessions)
  2. "validateSession" → tests for this method
  3. "session token validation" → related auth logic
  4. "authentication" → user model, auth controller
Result: Gets exactly what's needed to review the change
```

## Integration with PR Review

The new review pipeline becomes:

```
PR Webhook
   ↓
Parse diff → ChangedFile[]
   ↓
RetrievalService.retrieveRelevantContext()
   ↓
Vector search in pgvector
   ↓
Get top 20 ranked chunks
   ↓
ReviewProcessor (Claude review with context)
   ↓
Generate findings with awareness of related code
```

## Next: Update ReviewProcessor

To integrate this into the existing review flow:

1. Modify `ReviewProcessor` to accept context
2. Extract changed files from diff
3. Call `RetrievalService.retrieveRelevantContext()`
4. Pass context to Claude prompt
5. Claude review now has full codebase context

Example prompt enhancement:
```
Your task: review this PR

Changed code:
[diff here]

Related code context (from vector search):
[retrieval results here with symbols and paths]

Based on the changed code AND the related context, identify issues...
```

## Metrics

The RetrievalService logs:
- Number of changed files
- Number of queries generated
- Number of results retrieved
- Average similarity score
- Processing time

Example log:
```
[RETRIEVAL] Analyzing PR with 2 changed files
[RETRIEVAL] Generated 8 retrieval queries
[RETRIEVAL] Retrieved 20 relevant chunks (avg score: 0.72)
```

## Configuration

In SearchService, you can tune:
- Query count per search (default: 10)
- Total results limit (default: 20)
- Similarity threshold (future: filter by minimum score)

```typescript
const results = await this.search.searchSimilarCode(
  query,
  repositoryId,
  { 
    limit: 10,  // top 10 per query
    filePath?: string  // optional: limit to certain paths
  }
);
```

---

## Status: Phase 7 Complete ✅

RetrievalService is ready to integrate into the review pipeline.

Next: Modify ReviewProcessor to use context for smarter reviews.
