# Phase 4 End-to-End Test Plan

**Milestone:** Your first RAG verification

This document outlines the exact test you should run to verify Phase 4 works.

---

## Prerequisites

Before running this test, ensure:

1. ✅ PostgreSQL is running on `localhost:5432`
2. ✅ Database `codelens_ai` exists
3. ✅ Migration has been applied: `pnpm prisma migrate deploy`
4. ✅ Dev server is running: `pnpm dev`
5. ✅ At least one repository has been ingested (Phase 3 complete)

---

## The Test

### Step 1: Ingest a Repository

First, ingest the CodeLensAI repository itself (containing auth code):

```bash
# Start the API server
cd apps/api
pnpm dev

# In another terminal, trigger ingestion
# (Assumes you have a session cookie from logging in)

curl -X POST http://localhost:8080/api/repositories/YOUR_REPO_ID/ingestion/start \
  -H "Cookie: session=YOUR_SESSION_COOKIE" \
  -H "Content-Type: application/json" \
  -d '{"repositoryId": "YOUR_REPO_ID"}'

curl -X POST http://localhost:8080/api/repositories/cmtv9jtey0005kyvlx1y0yt6w/ingestion/start \
  -H "Cookie: codelens_session=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbXR2OWlzenAwMDAwa3l2bDBxN2V2ZGE3IiwiaWF0IjoxNzg5MDM3ODEzLCJleHAiOjE3ODk2NDI2MTN9.fRlOg8I3Y1Cdcsfwy6vjZR25mxrpo4t1NdFcBL0iL38" \
  -H "Content-Type: application/json" \
  -d '{"repositoryId": "cmtv9jtey0005kyvlx1y0yt6w"}'

  curl -X POST http://localhost:8080/api/search/similar \
  -H "Cookie: codelens_session=YOUR_SESSION_COOKIE" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "What handles authentication?",
    "repositoryId": "cmtv9jtey0005kyvlx1y0yt6w",
    "limit": 5
  }' | jq .

# Watch the status
curl -X GET http://localhost:8080/api/repositories/YOUR_REPO_ID/ingestion/status \
  -H "Cookie: session=YOUR_SESSION_COOKIE"

curl -X GET http://localhost:8080/api/repositories/cmtv9jtey0005kyvlx1y0yt6w/ingestion/status \
  -H "Cookie: codelens_session=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbXR2OWlzenAwMDAwa3l2bDBxN2V2ZGE3IiwiaWF0IjoxNzg5MDM3ODEzLCJleHAiOjE3ODk2NDI2MTN9.fRlOg8I3Y1Cdcsfwy6vjZR25mxrpo4t1NdFcBL0iL38"

# Wait for: "status": "COMPLETED"
```

### Step 2: Verify Data Is In Database

```sql
-- Connect to PostgreSQL
psql -U postgres -d codelens_ai

-- Check documents were created
SELECT COUNT(*) as total_docs FROM repository_documents 
WHERE "repositoryId" = 'YOUR_REPO_ID';
-- Should be > 0 (one per file)

-- Check chunks were created
SELECT COUNT(*) as total_chunks FROM document_chunks;
-- Should be > 0 (multiple per file)

-- Check embeddings were generated
SELECT COUNT(*) as embedded_chunks FROM document_chunks 
WHERE embedding IS NOT NULL;
-- Should equal total_chunks (all have embeddings)

-- Check the auth module was captured
SELECT path, COUNT(*) as chunks 
FROM repository_documents rd
JOIN document_chunks dc ON dc."documentId" = rd.id
WHERE rd.path LIKE '%auth%'
GROUP BY path;

-- Expected results (from the codebase):
-- src/modules/auth/session.guard.ts        | 2-3 chunks
-- src/modules/auth/session.service.ts      | 3-4 chunks
-- src/modules/auth/auth.controller.ts      | 2-3 chunks
-- src/modules/auth/current-user.decorator.ts | 1 chunk
-- src/modules/auth/auth.service.ts         | 3-4 chunks
```

### Step 3: The RAG Query

Now ask the system: **"What handles authentication?"**

```bash
curl -X POST http://localhost:8080/api/search/similar \
  -H "Cookie: session=YOUR_SESSION_COOKIE" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "What handles authentication?",
    "repositoryId": "YOUR_REPO_ID",
    "limit": 5
  }' | jq .
```

### Expected Response

You should get results similar to:

```json
[
  {
    "id": "chunk_xxx",
    "content": "export class SessionGuard implements CanActivate { ... }",
    "filePath": "src/modules/auth/session.guard.ts",
    "startLine": 12,
    "endLine": 35,
    "symbolName": "SessionGuard",
    "symbolType": "class",
    "similarity": 0.94,
    "branch": "main",
    "commitSha": "abc123...",
    "language": "TYPESCRIPT"
  },
  {
    "id": "chunk_yyy",
    "content": "async validateSession(token: string) { ... }",
    "filePath": "src/modules/auth/session.service.ts",
    "startLine": 42,
    "endLine": 58,
    "symbolName": "validateSession",
    "symbolType": "method",
    "similarity": 0.91,
    "branch": "main",
    "commitSha": "abc123...",
    "language": "TYPESCRIPT"
  },
  ...more results...
]
```

### ✅ Success Criteria

You've successfully implemented RAG if:

1. ✅ Query returns 5 chunks (or fewer if fewer available)
2. ✅ All returned chunks are from auth-related files
3. ✅ Similarity scores are between 0 and 1
4. ✅ Results are ranked by similarity (highest first)
5. ✅ File paths, line numbers, and symbols are correct
6. ✅ Query took <100ms

---

## Step 4: Advanced Test - PR Context

Now test with PR-context filtering (most important for Phase 5):

```bash
# Search for auth code only from the "develop" branch
curl -X POST http://localhost:8080/api/search/advanced \
  -H "Cookie: session=YOUR_SESSION_COOKIE" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "authentication",
    "repositoryId": "YOUR_REPO_ID",
    "filters": {
      "branch": "develop",
      "language": "TYPESCRIPT",
      "minSimilarity": 0.85,
      "limit": 3
    }
  }' | jq .
```

✅ **Success:** Returns only TypeScript results from develop branch with similarity ≥ 0.85

---

## Step 5: Statistics Test

Verify repository statistics:

```bash
curl -X POST http://localhost:8080/api/search/stats/YOUR_REPO_ID \
  -H "Cookie: session=YOUR_SESSION_COOKIE" | jq .
```

Expected output:

```json
{
  "totalDocuments": 42,
  "totalChunks": 420,
  "languages": {
    "TYPESCRIPT": 35,
    "JAVASCRIPT": 5,
    "JSON": 2
  },
  "branches": [
    "main",
    "develop"
  ],
  "latestCommitSha": "abc123def456..."
}
```

---

## Complete Test Script

Save as `test-phase4.sh`:

```bash
#!/bin/bash

REPO_ID="YOUR_REPO_ID"
SESSION="YOUR_SESSION_COOKIE"
API="http://localhost:8080"

echo "=== Phase 4 RAG Test ==="
echo ""

# Test 1: Basic search
echo "Test 1: Basic semantic search for 'authentication'"
curl -s -X POST "$API/api/search/similar" \
  -H "Cookie: session=$SESSION" \
  -H "Content-Type: application/json" \
  -d "{
    \"query\": \"What handles authentication?\",
    \"repositoryId\": \"$REPO_ID\",
    \"limit\": 5
  }" | jq '.[] | {filePath, similarity, symbolName}'

echo ""
echo "Test 2: Filtered search (TypeScript only, similarity ≥ 0.85)"
curl -s -X POST "$API/api/search/advanced" \
  -H "Cookie: session=$SESSION" \
  -H "Content-Type: application/json" \
  -d "{
    \"query\": \"authentication middleware\",
    \"repositoryId\": \"$REPO_ID\",
    \"filters\": {
      \"language\": \"TYPESCRIPT\",
      \"minSimilarity\": 0.85,
      \"limit\": 3
    }
  }" | jq '.[] | {filePath, similarity}'

echo ""
echo "Test 3: Repository statistics"
curl -s -X POST "$API/api/search/stats/$REPO_ID" \
  -H "Cookie: session=$SESSION" | jq '{totalDocuments, totalChunks, languages, branches}'

echo ""
echo "=== Tests Complete ==="
```

Run with:
```bash
chmod +x test-phase4.sh
./test-phase4.sh
```

---

## Database Verification

Before running the API test, verify the database is populated:

```bash
psql -U postgres -d codelens_ai << 'EOF'

-- Check ingestion completed
SELECT "ingestionStatus", COUNT(*) 
FROM repositories 
GROUP BY "ingestionStatus";

-- Check documents
SELECT COUNT(*) as total_documents 
FROM repository_documents;

-- Check chunks
SELECT COUNT(*) as total_chunks 
FROM document_chunks;

-- Check embeddings (should equal chunks)
SELECT COUNT(*) as chunks_with_embeddings 
FROM document_chunks 
WHERE embedding IS NOT NULL;

-- Sample a chunk
SELECT id, content, "startLine", "endLine" 
FROM document_chunks LIMIT 1;

-- Sample an embedding (first 10 values)
SELECT id, embedding::text 
FROM document_chunks 
WHERE embedding IS NOT NULL 
LIMIT 1;

EOF
```

---

## Performance Baseline

During your test, measure:

```bash
# Query latency (should be <100ms)
time curl -X POST http://localhost:8080/api/search/similar \
  -H "Cookie: session=$SESSION" \
  -H "Content-Type: application/json" \
  -d '{"query":"authentication","repositoryId":"YOUR_REPO_ID"}'

# Expected output:
# real    0m0.085s
# user    0m0.012s
# sys     0m0.008s
```

Breakdown:
- ~100ms total
  - ~80ms: Generate query embedding (Claude API)
  - ~10ms: Vector search (HNSW index)
  - ~10ms: Network + serialization

---

## Troubleshooting

### No results returned

**Cause:** Repository not ingested yet

```sql
SELECT "ingestionStatus" FROM repositories 
WHERE id = 'YOUR_REPO_ID';
-- Should show: COMPLETED
```

**Fix:** Wait for ingestion to complete or trigger it again

### Slow queries (>500ms)

**Cause:** HNSW index not created yet

```sql
SELECT indexname FROM pg_indexes 
WHERE tablename = 'document_chunks' 
AND indexname LIKE '%embedding%';
-- Should show: idx_document_chunks_embedding
```

**Fix:** Run migration: `pnpm prisma migrate deploy`

### Wrong results

**Cause:** Query embedding poor quality

Try more specific queries:
- ❌ "code" — too generic
- ✅ "JWT token validation" — more specific
- ✅ "session authentication guard" — very specific

### Type errors

**Fix:**
```bash
cd apps/api
pnpm prisma generate
pnpm type-check
```

---

## What This Proves

When all 5 tests pass, you've verified:

✅ **Phase 3 Works:** Code is chunked and embedded in database  
✅ **Phase 4 Works:** Search retrieves semantically similar code  
✅ **RAG Foundation:** The fundamental RAG mechanism works  
✅ **Performance:** <100ms queries with HNSW indexing  
✅ **Filtering:** Metadata filtering works (branch, language, etc.)  
✅ **PR Context:** Branch-aware retrieval ready for Phase 5  

---

## Next: Phase 5

Once verified, you're ready to integrate into PR reviews:

```typescript
// In reviews.service.ts

// Get context for each PR change
const context = await searchService.searchSimilarCode(
  change.content,
  repositoryId,
  {
    branch: pr.headRef,        // Exact branch
    commitSha: pr.headSha,     // Exact commit
    limit: 5                   // Top 5 similar chunks
  }
);

// Pass to Claude for better reviews
const review = await claude.generateReview({
  changedCode: change.content,
  relatedCode: context.map(c => c.content).join('\n\n'),
  prTitle: pr.title
});
```

---

## Congratulations! 🎉

If all tests pass, you have successfully built the **fundamental RAG mechanism** for CodeLensAI.

You can now:
- ✅ Ingest any GitHub repository
- ✅ Generate semantic embeddings for code
- ✅ Search for similar code in <10ms
- ✅ Filter by context (branch, commit, language)
- ✅ Return ranked results with similarity scores

**The next phase: Use this context to generate better PR reviews!**



# LATEST REPO DETAILS
# Repository ID: cmub5g2gw0001dbueoevm7rmo
# Full Name: Utkarsh-Sahni/CodeLensAI
# GitHub Token: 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

# 1. Trigger ingestion (internal endpoint - no auth needed)
curl -X POST http://localhost:8080/api/ingestion/process \
  -H "Content-Type: application/json" \
  -d '{
    "repositoryId": "cmub5g2gw0001dbueoevm7rmo",
    "githubToken": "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",
    "defaultBranch": "main"
  }'

# 2. Check ingestion status
curl -X GET http://localhost:8080/api/repositories/cmub5g2gw0001dbueoevm7rmo/ingestion/status \
  -H "Cookie: codelens_session=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbXR2OWlzenAwMDAwa3l2bDBxN2V2ZGE3IiwiaWF0IjoxNzg5OTg5MzQ4LCJleHAiOjE3OTA1OTQxNDh9.y6qb9MzL4AlrYWbI5ebqeP3KLhPG0g072JMoeYvODlY"

# 3. Verify data in database
# - Total documents created:
npx prisma db execute --stdin << 'EOF'
SELECT COUNT(*) as docs FROM repository_documents WHERE "repositoryId" = 'cmub5g2gw0001dbueoevm7rmo';
EOF

# - Total chunks created:
npx prisma db execute --stdin << 'EOF'
SELECT COUNT(*) as chunks FROM document_chunks;
EOF

# - Total chunks with embeddings:
npx prisma db execute --stdin << 'EOF'
SELECT COUNT(*) as embedded FROM document_chunks WHERE embedding IS NOT NULL;
EOF

# 4. RAG search query
curl -X POST http://localhost:8080/api/search/similar \
  -H "Cookie: codelens_session=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbXR2OWlzenAwMDAwa3l2bDBxN2V2ZGE3IiwiaWF0IjoxNzg5OTg5MzQ4LCJleHAiOjE3OTA1OTQxNDh9.y6qb9MzL4AlrYWbI5ebqeP3KLhPG0g072JMoeYvODlY" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "What handles authentication?",
    "repositoryId": "cmub5g2gw0001dbueoevm7rmo",
    "limit": 5
  }' | jq .

# 5. Advanced search with filters
curl -X POST http://localhost:8080/api/search/advanced \
  -H "Cookie: codelens_session=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbXR2OWlzenAwMDAwa3l2bDBxN2V2ZGE3IiwiaWF0IjoxNzg5OTg5MzQ4LCJleHAiOjE3OTA1OTQxNDh9.y6qb9MzL4AlrYWbI5ebqeP3KLhPG0g072JMoeYvODlY" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "authentication session guard",
    "repositoryId": "cmub5g2gw0001dbueoevm7rmo",
    "filters": {
      "language": "TYPESCRIPT",
      "filePath": "src/modules/auth"
    },
    "limit": 10
  }' | jq .
