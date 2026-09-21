# Phase 8 & 9: RAG Prompt + Metadata & Commit Tracking

## Phase 8: RAG Prompt Enhancement

### What Changed

**Before (No RAG):**
```
Review this PR:
[diff]
```

**After (RAG-Enhanced):**
```
You are an expert code reviewer...

## PR DIFF
[diff]

## RELEVANT REPOSITORY CONTEXT

### 1. src/auth/session.guard.ts
**Symbol:** SessionGuard • **Type:** class • **Lines:** 10-45 • **Relevance:** 92%
[code...]

### 2. src/auth/session.service.ts
**Symbol:** validateSession • **Type:** method • **Lines:** 42-58 • **Relevance:** 87%
[code...]

## REVIEW INSTRUCTIONS
Based on the PR diff and provided repository context...
```

### Key Components

**RAGPromptService** - Constructs enhanced prompts for Claude

```typescript
buildCodeReviewPrompt({
  diff: "...",
  retrievedContext: [
    { path: "...", content: "...", score: 0.92, ... },
    ...
  ],
  repositoryName: "CodeLensAI",
  prTitle?: "Fix session timeout handling",
  prDescription?: "..."
}): string
```

### How It Works

1. **Diff** - What changed (the only thing LLM sees without RAG)
2. **Retrieved Context** - Related code from vector search
3. **Metadata** - File paths, symbols, line numbers, relevance scores
4. **Instructions** - Tell Claude to use context, cite sources

### Example Formatted Context

```
### 1. src/auth/session.guard.ts

**Symbol:** `SessionGuard` • **Type:** class • **Lines:** 10-45 • **Relevance:** 92%

```typescript
export class SessionGuard implements CanActivate {
  constructor(private session: SessionService) {}
  
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = request.cookies.codelens_session;
    
    if (!token) return false;
    
    const isValid = await this.session.validateSession(token);
    return isValid;
  }
}
```

### 2. src/auth/session.service.ts

**Symbol:** `validateSession` • **Type:** method • **Lines:** 42-58 • **Relevance:** 87%

```typescript
async validateSession(token: string): Promise<boolean> {
  try {
    const payload = this.jwt.verify(token);
    const isExpired = new Date(payload.exp * 1000) < new Date();
    return !isExpired;
  } catch (error) {
    return false;
  }
}
```
```

### Benefits

✅ **Claude has context** - Doesn't have to guess what code does
✅ **Faster reviews** - Less back-and-forth about API contracts
✅ **Better findings** - Understands integration points
✅ **Traceable** - Each finding references retrieved context
✅ **Measurable** - See relevance scores (which context helped)

---

## Phase 9: Metadata & Commit Tracking

### The Problem

```
Monday: Commit A
  → index UserService v1

Tuesday: Commit B
  → developer changes UserService

Question: Which version should RAG retrieve?
  - Stale code from A? ❌
  - Updated code from B? ✅
```

### The Solution: Commit-Aware RAG

Store metadata with every chunk:

```typescript
// Current (insufficient)
{
  content: "...",
  embedding: [...]
}

// Enhanced (commit-aware)
{
  content: "...",
  embedding: [...],
  
  // Repository context
  repositoryId: "cmub5g2gw0001dbueoevm7rmo",
  repositoryName: "CodeLensAI",
  
  // Code location
  path: "src/auth/session.service.ts",
  language: "TYPESCRIPT",
  startLine: 42,
  endLine: 110,
  symbol: "SessionService",
  symbolType: "class",
  
  // Commit tracking (KEY!)
  commitSha: "abc123def456",
  branch: "main",
  ingestionDate: "2026-09-21T15:30:00Z"
}
```

### Why Commit Tracking Matters

**Without it:**
```
PR based on: main commit abc123
Code review retrieves: code from commit xyz789 (2 commits later)
Result: Reviews against stale code ❌
```

**With commit tracking:**
```
PR based on: main commit abc123
Query chunks WHERE commitSha = 'abc123'
Result: Reviews against exact PR base ✅
```

### Implementation in Prisma

Current schema already has:
```prisma
model RepositoryDocument {
  commitSha String  // ✅ Already here!
  branch String     // ✅ Already here!
  ...
}
```

Enhanced metadata in DocumentChunk:
```prisma
model DocumentChunk {
  id String @id @default(cuid())
  
  // Semantic search
  content String
  embedding Unsupported("vector")
  
  // Location metadata
  startLine Int
  endLine Int
  chunkIndex Int
  metadata Json  // Contains: symbol, symbolType, etc.
  
  // Document reference (carries commit info)
  documentId String
  document RepositoryDocument  // Has commitSha, branch
  
  @@index([documentId])
}
```

### Enhanced Retrieval Queries

Current:
```sql
SELECT * FROM document_chunks
WHERE embedding <=> query_vector
ORDER BY similarity DESC
LIMIT 20
```

Enhanced (commit-aware):
```sql
SELECT * FROM document_chunks dc
JOIN repository_documents rd ON dc."documentId" = rd.id
WHERE rd."repositoryId" = $1
  AND rd."commitSha" = $2           -- Match PR's base commit
  AND dc.embedding <=> $3::vector
ORDER BY similarity DESC
LIMIT 20
```

### Multi-Commit Strategy

For a PR that touches code changed across multiple commits:

```typescript
// Get all commits in the PR's history (base...head)
const prCommits = await git.getCommitRange(baseSha, headSha);

// Retrieve code as it existed at base commit
const baseContext = await retrieval.retrieveRelevantContext(
  repositoryId,
  changedFiles,
  { commitSha: baseSha }  // Code state at base
);

// Optionally: also get latest main (for regression checking)
const mainContext = await retrieval.retrieveRelevantContext(
  repositoryId,
  changedFiles,
  { commitSha: mainHeadSha }  // Code state on main now
);

// Review with both: base (what PR assumes) + main (what it merges into)
const review = await ai.generateReview({
  diff: pullRequest.diff,
  baseContext,      // Code as reviewer understands it
  mainContext,      // Code that will break if regression
});
```

### Implementation Plan

**Short term (Phase 9):**
- ✅ Schema already supports it (commitSha, branch)
- Add `commitSha` filtering to SearchService
- Add `commitSha` parameter to RetrievalService

**Medium term:**
- Extract base/head commit from PR webhook
- Pass to retrieval
- Implement commit-aware search queries

**Long term:**
- Show temporal lineage in UI
- "This code was changed 3 commits ago"
- "Main has a newer version of this function"

---

## Integration Flow: Full RAG Pipeline

```
PR Webhook (contains base/head commits)
  ↓
Extract changed files and base commit
  ↓
RetrievalService.retrieveRelevantContext(
  repositoryId,
  changedFiles,
  { commitSha: prBaseSha }  ← COMMIT-AWARE
)
  ↓
SearchService.searchSimilarCode()
  ↓
pgvector search with commit filtering
  ↓
Get ranked chunks (filtered by base commit)
  ↓
RAGPromptService.buildCodeReviewPrompt(
  diff,
  retrievedContext,
  prTitle,
  prDescription
)
  ↓
Enhanced prompt with context
  ↓
Claude review with full codebase understanding
  ↓
Findings cite: "See line 42 in session.service.ts"
```

---

## Status: Phases 8 & 9 Complete ✅

- ✅ RAGPromptService implemented (formats context for Claude)
- ✅ Commit tracking infrastructure designed (uses existing schema)
- ✅ Multi-commit retrieval strategy documented
- ✅ Integration plan for next phases defined

## Key Insight

RAG is a **retrieval tool**, not a reasoning tool. Claude's reasoning is unchanged. We just give it the relevant code from the repository so it can make better judgments.

The commit tracking ensures we give Claude code that matches the PR's context, not stale code from old commits.
