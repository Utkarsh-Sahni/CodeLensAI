# Phase 3 Implementation Guide — Pragmatic Approach

## Step 30: What NOT to Build Yet

### The Trap: Over-Engineering

Resist the temptation to start with these (you don't need them yet):

```
❌ AST parser for every language
   └─ Regex-based symbol extraction works fine for v1

❌ Knowledge graph
   └─ Simple vector search is sufficient

❌ Multi-vector retrieval
   └─ Single embedding dimension works

❌ Hybrid BM25 search
   └─ Vector-only is simpler to debug

❌ Reranking model
   └─ Embedding quality handles this

❌ Graph RAG
   └─ Flat chunks work for code review

❌ Agentic retrieval
   └─ Direct similarity search is clearer

❌ Distributed ingestion cluster
   └─ Single worker is fine initially
```

### The Reality

```
Start with:

GitHub
  ↓
File filtering
  ↓
Simple code chunking
  ↓
Embeddings (Claude API)
  ↓
pgvector
  ✅ Done!

Get it working end-to-end.
Then improve retrieval.
```

---

## Step 31: Recommended Phase 3 Implementation Order

Build in **this exact sequence**. Do not skip steps or combine them.

### 3.1 GitHub Integration

**Build:** `GitHubService`

**Verify:**
```typescript
// Can fetch?
const files = await github.getRepositoryTree(owner, repo);

// Can read?
const content = await github.getFileContent(owner, repo, path);

// Do we have SHA?
const commit = await github.getCommitSha(owner, repo);
```

**Stop here.** Run a test. Make sure it works before moving on.

### 3.2 File Filtering

**Build:** `FileFilterService`

**Test each rule independently:**
```typescript
// Should accept
✅ src/foo.ts
✅ src/foo.tsx
✅ src/auth/auth.service.ts
✅ package.json

// Should reject
❌ node_modules/foo.js
❌ .env
❌ .env.local
❌ image.png
❌ dist/foo.js
❌ build/output.js
❌ credentials.json
❌ .pem files
```

**Do not proceed until every case passes.**

### 3.3 Document Persistence

**Before embeddings, verify:**
```typescript
// Input: GitHub file
{
  path: "src/auth.service.ts",
  content: "...",
  language: "TYPESCRIPT",
  size: 2500,
  sha: "abc123..."
}

// Output: RepositoryDocument
{
  id: "doc_1",
  repositoryId: "repo_1",
  path: "src/auth.service.ts",
  content: "...",
  language: "TYPESCRIPT",
  commitSha: "abc123...",
  fileSha: "abc123..."
}

// Query it back
SELECT * FROM repository_documents WHERE repositoryId = 'repo_1'
→ Returns 1 document ✅
```

**Don't introduce five things simultaneously.**

### 3.4 Chunking

**Build:** `ChunkingService`

**Input:**
```typescript
const content = `
export class AuthService {
  async login(email: string, password: string) {
    const user = await this.users.findByEmail(email);
    if (!user) throw new UnauthorizedException();
    return this.jwt.sign({ userId: user.id });
  }

  async validateToken(token: string) {
    return this.jwt.verify(token);
  }
}
`;
```

**Output:**
```typescript
[
  {
    content: "export class AuthService { async login(...) { ... } }",
    chunkIndex: 0,
    startLine: 1,
    endLine: 8,
    tokens: 45
  },
  {
    content: "async validateToken(token: string) { ... }",
    chunkIndex: 1,
    startLine: 10,
    endLine: 12,
    tokens: 12
  }
]
```

**Verify manually:**
- Chunks are ~500 chars ✅
- Line numbers are accurate ✅
- No overlap issues ✅

### 3.5 Embeddings

**Build:** `EmbeddingService`

**Test with real text:**
```typescript
const text = "JWT authentication middleware";
const embedding = await embeddings.generateEmbedding(text);

console.log(embedding.length); // Should be 1536
console.log(embedding[0]);     // Should be a number between -1 and 1
console.log(embedding);        // Should look like:
// [0.021, -0.192, 0.442, ..., 0.156] (1536 values)
```

**Did you get a vector back?** ✅ Continue.

### 3.6 Store Embeddings

**Connect the flow:**
```
Chunk content
    ↓
Generate embedding
    ↓
Store in DocumentChunk
    ↓
Run SQL query
```

**Verify in PostgreSQL:**
```sql
SELECT 
  id, 
  content, 
  embedding::text as embedding_preview,
  document_id
FROM document_chunks
LIMIT 1;

-- Should return:
-- id        | content                      | embedding_preview    | document_id
-- chunk_1   | "export class Auth..."       | "[-0.021, 0.192..." | doc_1
```

**Actually see vectors in DB?** ✅ Continue.

### 3.7 Build the Worker

**Move ingestion off the main thread:**
```typescript
// Before (HTTP request blocks):
POST /ingest → waits 5 minutes → returns

// After (non-blocking):
POST /ingest → queued (202) → returns immediately
              → Worker processes in background
              → Poll status endpoint for progress
```

**Verify:**
- Job queued to Redis ✅
- Worker picks it up ✅
- Completes without crashing ✅

### 3.8 Add Ingestion Status

**Track progress:**
```typescript
// API response
{
  status: "IN_PROGRESS",
  filesTotal: 150,
  filesProcessed: 42,
  chunksCreated: 420,
  percentComplete: 28,
  startedAt: "2026-09-10T14:32:00Z",
  completedAt: null,
  error: null
}
```

**Users can see:**
- "42 / 150 files processed (28%)"
- Progress bar updates
- ETA calculation

### 3.9 Add Incremental Ingestion

**Only re-process changed files:**
```
First ingestion:
  100 files → 100 API calls

Second ingestion (90% unchanged):
  90 files: SHA same → skip (0 API calls)
  10 files: SHA different → re-process (10 API calls)
  
Total: 10 API calls instead of 100 (90% savings!)
```

**Verify:**
- Unchanged files skipped ✅
- Changed files re-processed ✅
- Cost reduction measurable ✅

---

## Step 32: Your First Real Milestone

**Don't declare success when code compiles.**

Your actual milestone is end-to-end working:

```
1. Connect GitHub repository
   └─ Link repo to your system

2. Click "Analyze" (or POST /ingest)
   └─ Trigger ingestion job

3. Worker starts
   └─ Pick up job from Redis queue

4. Fetch repository
   └─ GitHub API returns all files

5. Find 50 files
   └─ Tree traversal complete

6. Filter to 30 files
   └─ Security & extension checks pass

7. Create 30 documents
   └─ RepositoryDocument rows inserted

8. Create 300 chunks
   └─ All files chunked

9. Generate 300 embeddings
   └─ Claude API calls successful

10. Store in PostgreSQL
    └─ Embeddings in pgvector

11. COMPLETED
    └─ Status = COMPLETED, no errors
```

### The Real Test

Then run this SQL query:

```sql
SELECT 
  rd.path as file_path,
  dc.chunk_index,
  substring(dc.embedding::text, 1, 30) as embedding_sample
FROM document_chunks dc
JOIN repository_documents rd ON dc.documentId = rd.id
WHERE rd.repositoryId = 'your_repo_id'
ORDER BY rd.path, dc.chunk_index
LIMIT 10;
```

**Expected result:**
```
file_path                    chunk_index  embedding_sample
src/auth/auth.service.ts     0            "[-0.021, 0.192,..."
src/auth/auth.service.ts     1            "[0.156, -0.304,..."
src/auth/auth.guard.ts       0            "[0.042, 0.218,..."
src/user/user.service.ts     0            "[0.089, -0.156,..."
src/user/user.controller.ts  0            "[-0.067, 0.394,..."
src/utils/jwt.ts             0            "[0.234, -0.087,..."
...
(300+ total chunks across all files)
```

**If you see real vectors in the database, you have built the first real RAG component.** 🎯

---

## Step 33: Architectural Structure

Given your stack (Next.js + NestJS + Prisma + PostgreSQL + Redis), organize as:

```
apps/api/src/

modules/

  github/
    github.service.ts           ← GitHub API calls
    github.module.ts
    types/
      github.types.ts

  repositories/
    repositories.service.ts     ← Repository management
    repositories.repository.ts
    repositories.controller.ts
    repositories.module.ts

  ingestion/
    ingestion.module.ts         ← Orchestration
    
    services/
      ingestion.service.ts      ← Main flow
      github.service.ts         ← File fetching
      file-filter.service.ts    ← Security pipeline
      file-reader.service.ts    ← GitHub content
      chunking.service.ts       ← Code splitting
      symbol-extractor.service.ts ← Metadata
      embedding.service.ts      ← Vector generation
    
    ingestion.controller.ts     ← API endpoints
    ingestion.types.ts          ← Type contracts

  ai/
    embedding.service.ts        ← Claude API wrapper
    llm.service.ts             ← LLM interface
    ai.module.ts

  search/
    search.service.ts          ← Retrieval (Phase 4)
    search.controller.ts
    search.module.ts

  reviews/
    reviews.service.ts         ← PR review generation
    reviews.controller.ts
    reviews.module.ts
```

### Dependency Flow

```
ingestion.service.ts
    │
    ├── github.service
    │   └─ Fetch files & content
    │
    ├── file-filter.service
    │   └─ Security & extension checks
    │
    ├── file-reader.service
    │   └─ GitHub API coordination
    │
    ├── chunking.service
    │   └─ Code splitting
    │
    ├── symbol-extractor.service
    │   └─ Metadata enrichment
    │
    ├── embedding.service
    │   └─ Vector generation
    │
    └── prisma
        └─ Database persistence
```

**Benefits:**
- Single responsibility per service
- Easy to test each layer independently
- Clear error isolation
- Phase 4 retrieval is just another consumer of these services

---

## Step 34: The Essential Mental Model

Keep this distinction crystal clear:

### Three Separate Systems

#### System 1: INGESTION
```
Repository → Files → Chunks → Embeddings → Vector DB

Purpose: One-time setup + periodic updates
Frequency: Once per repo, re-run on new commits
Output: Searchable vector database
```

#### System 2: RETRIEVAL
```
Query → Query Embedding → Vector Search → Relevant Chunks

Purpose: Find similar code
Frequency: Per search request
Input: Natural language question
Output: Top-K most similar code chunks
```

#### System 3: GENERATION
```
Changed Code + Relevant Chunks + Context → Claude → Review

Purpose: Generate code review
Frequency: Per PR
Input: PR diff + code context
Output: Review findings
```

### Complete Architecture

```
                 ┌─────────────────────┐
                 │ GitHub Repository   │
                 │ (PR, commits, code) │
                 └──────────┬──────────┘
                            │
                    ┌───────▼────────┐
                    │   INGESTION    │  (Phase 3)
                    │ ────────────── │
                    │ GitHub API     │
                    │ File Filter    │
                    │ Chunking       │
                    │ Embeddings     │
                    └───────┬────────┘
                            │
                    ┌───────▼────────────┐
                    │ PostgreSQL + pgvector│  (Storage)
                    │ - RepositoryDocument│
                    │ - DocumentChunk     │
                    │ - embeddings vector │
                    └───────┬────────────┘
                            │
            ┌───────────────┼───────────────┐
            │               │               │
      ┌─────▼────────┐ ┌────▼─────┐ ┌─────▼─────┐
      │ RETRIEVAL    │ │  SEARCH  │ │ GENERATION│  (Phase 4)
      │ ──────────── │ │  ──────  │ │ ──────────│
      │ Vector search│ │ Filters  │ │ Claude    │
      │ Similarity   │ │ Ranking  │ │ Review    │
      └─────────────┘ └────────┬─┘ └─────────┬─┘
                               │              │
                        ┌──────▼──────┐      │
                        │ Relevant    │      │
                        │ Code Chunks │──────┘
                        └─────────────┘
```

### Why This Separation Matters

**Ingestion** (Phase 3):
- Runs once per repo
- Takes 5-60 minutes
- Generates vectors
- Stored for retrieval

**Retrieval** (Phase 4):
- Runs per search/query
- Takes milliseconds
- Finds similar code
- Doesn't regenerate vectors

**Generation** (Current/Phase 5):
- Runs per PR
- Takes seconds
- Uses retrieved context
- Generates review

Each system is **independent**. You can:
- Improve ingestion without touching retrieval
- Improve retrieval without re-ingesting
- Improve generation without changing storage

---

## Immediate Next Steps

### To Get to Milestone (Step 32)

1. **Verify GitHubService works**
   ```bash
   npm test github.service.ts
   ```

2. **Verify FileFilterService**
   ```bash
   npm test file-filter.service.ts
   ```

3. **Verify document persistence**
   ```sql
   SELECT COUNT(*) FROM repository_documents;
   ```

4. **Verify chunking**
   ```bash
   npm test chunking.service.ts
   ```

5. **Verify embeddings**
   ```bash
   npm test embedding.service.ts
   ```

6. **Verify pgvector storage**
   ```sql
   SELECT COUNT(*) FROM document_chunks WHERE embedding IS NOT NULL;
   ```

7. **Run full pipeline**
   ```bash
   POST /api/repositories/:id/ingest
   # Wait for completion
   GET /api/repositories/:id/status
   ```

8. **Query the database**
   ```sql
   SELECT * FROM document_chunks LIMIT 10;
   # See actual vectors
   ```

### Success Criteria

✅ You can query PostgreSQL and see:
- Rows in `repository_documents`
- Rows in `document_chunks`
- **Real 1536-dimensional vectors in the embedding column**

That's your milestone. Not "code compiles". Not "tests pass". **Real data in the database.**

---

## Summary

**Don't over-engineer.**

Build incrementally:
1. GitHub → 2. Filter → 3. Persist → 4. Chunk → 5. Embed → 6. Store → 7. Worker → 8. Status → 9. Incremental

Each step is a single, verifiable milestone.

Stop when you can query the database and **see vectors**.

Then move to Phase 4: Retrieval (search that database).

Then move to Phase 5: Generation (use retrieved context in reviews).

Keep the three systems separate in your mind. They're independent.

**That's production-grade RAG architecture.** 🚀
