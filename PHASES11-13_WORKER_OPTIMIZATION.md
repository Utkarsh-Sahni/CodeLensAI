# Phases 11-13: Worker Architecture & Optimization

## Context

Phases 7-10 built the **RAG system** (retrieval, prompts, Claude integration).

Phases 11-13 optimize the **ingestion pipeline** using your existing Redis/worker architecture.

Goal: From "sync, re-index everything" → "async, incremental updates, cached embeddings"

---

## Phase 11: Asynchronous Ingestion

### Current State (Blocking)

```
POST /api/repositories/:id/ingestion/start
              ↓
        Wait 30+ seconds
              ↓
      Index entire repository
              ↓
      Return response
```

**Problem:** 
- User waits for entire indexing to complete
- If it fails, user has no visibility
- Worker architecture exists but not used for ingestion

### Target State (Non-Blocking)

```
POST /api/repositories/:id/ingestion/start
              ↓
        Enqueue Job
              ↓
      Return immediately (202 Accepted)
              ↓
Ingestion Worker processes in background
              ↓
User can check status with: GET /api/repositories/:id/ingestion/status
```

### Implementation

Create new job type:

```typescript
// In Redis queue
interface RepositoryIndexJob {
  jobId: string;
  repositoryId: string;
  ownerId: string;
  repositoryFullName: string;
  defaultBranch: string;
  githubToken: string;  // Already encrypted
}

// Enqueue from API
@Post(':id/ingestion/start')
async startIngestion(@Param('id') repositoryId: string) {
  const job = await this.ingestionQueue.add('repository-index', {
    repositoryId,
    // ... other metadata
  });
  
  return {
    jobId: job.id,
    status: 'PENDING',
    message: 'Indexing queued'
  };
}

// Check status
@Get(':id/ingestion/status')
async getStatus(@Param('id') repositoryId: string) {
  const repo = await this.prisma.repository.findUnique({
    where: { id: repositoryId },
    select: {
      filesTotal: true,
      filesProcessed: true,
      chunksCreated: true,
      ingestionStartedAt: true,
      ingestionCompletedAt: true,
      ingestionError: true
    }
  });
  
  return {
    filesTotal: repo.filesTotal,
    filesProcessed: repo.filesProcessed,
    chunksCreated: repo.chunksCreated,
    percentComplete: repo.filesTotal > 0 
      ? Math.round((repo.filesProcessed / repo.filesTotal) * 100)
      : 0,
    startedAt: repo.ingestionStartedAt,
    completedAt: repo.ingestionCompletedAt,
    error: repo.ingestionError
  };
}
```

### Worker Implementation

```typescript
// apps/worker/src/ingestion-processor.ts
async processRepositoryIndex(job: Job<RepositoryIndexJob>) {
  const { repositoryId, githubToken, defaultBranch } = job.data;
  
  try {
    // Progress updates
    job.progress(10);  // Fetching files
    const files = await fileReader.readRepositoryFiles(...);
    
    job.progress(20);  // Filtering
    const filtered = files.filter(f => fileFilter.shouldIndex(f));
    
    job.progress(30);  // Chunking
    for (const file of filtered) {
      const chunks = chunking.chunkContent(file.content);
      await prisma.documentChunk.createMany({ data: chunks });
      
      job.progress(30 + (70 * currentProgress / filtered.length));
    }
    
    job.progress(95);  // Embeddings
    await chunkEmbedder.embedRepository(repositoryId);
    
    job.progress(100);  // Complete
    await prisma.repository.update({
      where: { id: repositoryId },
      data: { ingestionCompletedAt: new Date() }
    });
    
    return { success: true };
  } catch (error) {
    await prisma.repository.update({
      where: { id: repositoryId },
      data: { ingestionError: error.message }
    });
    throw error;
  }
}
```

### Benefits

✅ **Non-blocking:** User gets response immediately  
✅ **Progress tracking:** Can check status with GET endpoint  
✅ **Better UX:** Show progress bar on frontend  
✅ **Observability:** Worker logs are separate from API  
✅ **Retry logic:** BullMQ handles retries automatically  

---

## Phase 12: Incremental Updates (Smart Diffing)

### Current Problem

Every time you re-index a repository:
- Download entire repository
- Re-chunk everything
- Re-embed everything
- Replace old chunks

**Cost:** Wasteful if only 1 file changed.

### The Solution: Commit + File SHA Tracking

```typescript
// Database already has this:
model RepositoryDocument {
  id String
  repositoryId String
  path String
  fileSha String       // ← Track file content hash
  commitSha String     // ← Track which commit
  language DocumentLanguage
  content String
  totalLines Int
}

// Algorithm:
// 1. Fetch current files from GitHub
// 2. For each file:
//    a. Calculate SHA of file content
//    b. Check if (repositoryId, path, fileSha) exists in DB
//    c. If YES and same SHA → skip (unchanged)
//    d. If NO or different SHA → re-chunk, re-embed

async indexIncrementally(repositoryId: string) {
  const currentFiles = await github.getFiles(repo);
  
  for (const file of currentFiles) {
    const fileSha = calculateSha(file.content);
    
    const existing = await prisma.repositoryDocument.findUnique({
      where: {
        repositoryId_path: {
          repositoryId,
          path: file.path
        }
      }
    });
    
    // Skip if file unchanged
    if (existing && existing.fileSha === fileSha) {
      console.log(`Skipping ${file.path} (unchanged)`);
      continue;
    }
    
    // Delete old chunks if file changed
    if (existing) {
      await prisma.documentChunk.deleteMany({
        where: { documentId: existing.id }
      });
    }
    
    // Re-chunk and re-embed only this file
    const chunks = chunking.chunkContent(file.content);
    const doc = await prisma.repositoryDocument.upsert({
      where: { repositoryId_path: { repositoryId, path: file.path } },
      update: { fileSha, content: file.content },
      create: { 
        repositoryId, 
        path: file.path, 
        fileSha,
        content: file.content,
        language: detectLanguage(file.path)
      }
    });
    
    // Only embed the new/changed chunks
    await chunkEmbedder.embedChunksForDocument(doc.id);
  }
}
```

### Impact

**Before (Full Re-Index):**
```
Repository: 500 files, 50,000 chunks, 50 changed

Cost: Embed 50,000 chunks @ $0.10 per 1K = $5

Time: 2 minutes
```

**After (Incremental):**
```
Repository: 500 files, 50,000 chunks, 50 changed

Cost: Embed ~1,500 chunks (30 chunks × 50 files) @ $0.10 per 1K = $0.15

Time: 15 seconds
```

**Savings: 97% cost reduction, 8x faster** ✅

---

## Phase 13: Caching Strategy

### What to Cache

You have Redis. Use it strategically.

#### 1. Embedding Cache

```typescript
// Before (always generate):
const embedding = await embeddingService.generateEmbedding(chunk.content);

// After (cache):
const cacheKey = `embedding:${hash(chunk.content)}`;
let embedding = await redis.get(cacheKey);

if (!embedding) {
  // Not cached, generate
  embedding = await embeddingService.generateEmbedding(chunk.content);
  
  // Cache for 1 year (content doesn't change)
  await redis.set(cacheKey, JSON.stringify(embedding), 'EX', 31536000);
}
```

**Why:** Same code often appears in multiple files or repositories. Cache prevents re-embedding.

#### 2. Repository Index Status

```typescript
// Before (query database every time):
@Get(':id/ingestion/status')
async getStatus(id: string) {
  return await prisma.repository.findUnique(...);
}

// After (cache with TTL):
const cacheKey = `repo-status:${repositoryId}`;
let status = await redis.get(cacheKey);

if (!status) {
  status = await prisma.repository.findUnique(...);
  await redis.set(cacheKey, JSON.stringify(status), 'EX', 300);  // 5 min TTL
}

return status;
```

**Why:** Status queries are frequent. Database reads add up.

#### 3. Retrieval Results Cache

```typescript
// Before (always search vector store):
const results = await search.searchSimilarCode(query, repositoryId);

// After (cache with PR context):
const cacheKey = `search:${repositoryId}:${hash(query)}:${commitSha}`;
let results = await redis.get(cacheKey);

if (!results) {
  results = await search.searchSimilarCode(query, repositoryId, { commitSha });
  
  // Cache for 1 day (code doesn't change much within a day)
  await redis.set(cacheKey, JSON.stringify(results), 'EX', 86400);
}

return results;
```

**Why:** Same queries for similar PRs. Cache avoids redundant vector searches.

#### 4. Job State

```typescript
// Track which jobs are running
const jobKey = `job:${repositoryId}`;
await redis.set(jobKey, JSON.stringify({
  jobId: job.id,
  status: 'IN_PROGRESS',
  progress: 45,
  startedAt: Date.now()
}), 'EX', 3600);  // 1 hour TTL

// Quick status check without database
const status = await redis.get(jobKey);
```

**Why:** Worker state queries are frequent. Redis is faster than database.

### Cache Invalidation Strategy

| What | When to Invalidate | How |
|------|-------------------|-----|
| Embedding | Never (content hash is unique) | N/A |
| Repo status | When ingestion completes | Delete key |
| Search results | When new commits indexed | Delete all search:* keys for repo |
| Job state | When job completes | Delete key (TTL handles it) |

---

## Timeline

| Phase | Task | When |
|-------|------|------|
| 7-10 | RAG System | ✅ Complete |
| 11 | Async Ingestion | After Phase 10 validation |
| 12 | Incremental Updates | After Phase 11 works |
| 13 | Caching | After Phase 12 optimized |

---

## Production Readiness

### Phase 11 Enables
- Non-blocking ingestion
- Progress tracking
- Better error handling
- Parallel processing

### Phase 12 Enables
- 97% cost reduction
- 8x faster indexing
- Scales to large repositories

### Phase 13 Enables
- 50%+ fewer API calls
- Faster status checks
- Better user experience

---

## Current State (Phase 9)

You already have:
- ✅ BullMQ worker infrastructure
- ✅ Redis connection
- ✅ Database schema with fileSha, commitSha
- ✅ Basic ingestion processor

Phase 11 just moves this async (2 lines of code change to job enqueueing).
Phase 12 adds file SHA comparison (10 lines of code).
Phase 13 adds Redis caching (15 lines per cache key).

**All feasible and modular.**

---

## Not Required for MVP

Don't implement Phases 11-13 until:
- Phase 10 (RAG integration) proves the concept works
- You have real users experiencing slow indexing
- Cost tracking shows embedding bills are significant

For now: Focus on Phase 10 (make RAG work end-to-end).

Later: Phase 11-13 (make it fast and cheap).

