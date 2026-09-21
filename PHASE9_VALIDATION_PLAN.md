# Phase 9 Validation Plan

## Goal

Prove that Phase 9 (commit-aware retrieval) actually works end-to-end before moving to Phase 10.

## What We Built (Phase 9)

```
RetrievalService → SearchService (with commitSha filter) → RAGPromptService
     ↓                    ↓                                     ↓
Smart queries    Vector search filtered              Formatted prompt
                 by commit
```

## What We Need to Test

### Test 1: Commit Filtering Works
**Question:** Does SearchService actually filter by commitSha?

```bash
# Verify raw SQL includes commit filter
grep -A 5 "WHERE rd.\"commitSha\"" apps/api/src/modules/search/search.service.ts
# Expected: Found

# Unit test (pseudo):
const result = await search.searchSimilarCode(
  "getUserById",
  repositoryId,
  { commitSha: "abc123", limit: 5 }
);
// Verify: all results have commitSha: "abc123"
```

---

### Test 2: Query Generation Works
**Question:** Does RetrievalService generate smart queries?

```bash
# Verify query extraction logic exists
grep -A 20 "generateRetrievalQueries" apps/api/src/modules/search/retrieval.service.ts
# Expected: Extracts function names, keywords, patterns

# Unit test (pseudo):
const queries = retrieval['generateRetrievalQueries']([
  {
    path: "src/auth/session.service.ts",
    hunks: [
      {
        content: `
          async validateSession(token: string) {
            const payload = this.jwt.verify(token);
            return !isExpired(payload);
          }
        `
      }
    ]
  }
]);

// Expected queries to include:
// ["validateSession", "jwt verify", "auth", ...]
```

---

### Test 3: Metadata Preserved
**Question:** Does RetrievalContext include all needed fields?

```bash
# Verify interface in code
grep -A 15 "interface RetrievalContext" apps/api/src/modules/search/retrieval.service.ts
# Expected: includes path, symbolName, startLine, endLine, commitSha, etc.
```

---

### Test 4: Prompt Formatting Works
**Question:** Does RAGPromptService format context correctly?

```bash
# Unit test (pseudo):
const prompt = ragPrompt.buildCodeReviewPrompt({
  diff: "...",
  retrievedContext: [
    {
      path: "src/auth/session.service.ts",
      content: "...",
      score: 0.92,
      startLine: 42,
      endLine: 58,
      symbolName: "validateSession",
      symbolType: "method"
    }
  ],
  baseSha: "abc123",
  prTitle: "Fix session timeout"
});

// Verify prompt includes:
console.assert(prompt.includes("Base Commit: abc"), "Missing base commit");
console.assert(prompt.includes("Repository Context"), "Missing context header");
console.assert(prompt.includes("validateSession"), "Missing symbol name");
console.assert(prompt.includes("42-58"), "Missing line numbers");
console.assert(prompt.includes("92%"), "Missing relevance score");
console.assert(prompt.includes("src/auth/session.service.ts"), "Missing file path");
```

---

### Test 5: Multi-Commit Retrieval Works
**Question:** Can we retrieve context from two commits?

```bash
# Unit test (pseudo):
const { baseContext, mainContext } = 
  await retrieval.retrieveContextWithHistory(
    repositoryId,
    changedFiles,
    "abc123",  // base commit
    "xyz789"   // main commit
  );

console.assert(baseContext.length > 0, "No base context");
console.assert(mainContext.length > 0, "No main context");
console.assert(
  baseContext.every(c => c.commitSha === "abc123"),
  "Base context has wrong commits"
);
console.assert(
  mainContext.every(c => c.commitSha === "xyz789"),
  "Main context has wrong commits"
);
```

---

### Test 6: Type Safety
**Question:** Does code compile with no TypeScript errors?

```bash
# Run type checker
cd apps/api && pnpm type-check
# Expected: No errors
```

---

### Test 7: Backward Compatibility
**Question:** Does old code still work without new options?

```bash
# Old usage (without commitSha):
const results = await search.searchSimilarCode(
  "function",
  repositoryId
);
// Expected: Still works, returns results

// New usage (with commitSha):
const results = await search.searchSimilarCode(
  "function",
  repositoryId,
  { commitSha: "abc123" }
);
// Expected: Works, filters by commit
```

---

## Integration Test (When Phase 10 Ready)

Once ReviewProcessor is updated to call all three services:

```typescript
// E2E test (pseudo):
const pr = {
  repository: { id: "repo-id" },
  changed_files: ["src/auth/session.service.ts"],
  base: { sha: "abc123" },
  head: { sha: "xyz789" },
  diff: "...",
  title: "Fix session timeout"
};

// 1. Retrieve at base commit
const context = await retrieval.retrieveRelevantContext(
  pr.repository.id,
  pr.changed_files,
  { commitSha: pr.base.sha }
);
console.assert(context.length > 0, "No context retrieved");
console.assert(
  context.every(c => c.commitSha === pr.base.sha),
  "Context has wrong commits"
);

// 2. Build prompt
const prompt = ragPrompt.buildCodeReviewPrompt({
  diff: pr.diff,
  retrievedContext: context,
  repositoryName: "CodeLensAI",
  prTitle: pr.title,
  baseSha: pr.base.sha,
  headSha: pr.head.sha
});
console.assert(prompt.includes("Base Commit"), "Missing base SHA in prompt");
console.assert(prompt.includes("Repository Context"), "Missing context section");

// 3. Verify prompt is reasonable size
const metrics = ragPrompt.getPromptMetrics({
  diff: pr.diff,
  retrievedContext: context,
  repositoryName: "CodeLensAI",
  prTitle: pr.title
});
console.assert(metrics.totalPromptCharacters < 50000, "Prompt too large");
console.assert(metrics.contextChunks <= 20, "Too many chunks");
```

---

## Validation Checklist

- [ ] **Commit filtering works** — SQL includes WHERE commitSha = $N
- [ ] **Query generation works** — Extracts function names, keywords
- [ ] **Metadata preserved** — RetrievalContext has all fields
- [ ] **Prompt formatting works** — Includes context with metadata
- [ ] **Multi-commit retrieval works** — base + main both succeed
- [ ] **Type safety** — `pnpm type-check` passes
- [ ] **Backward compatible** — Old code still works
- [ ] **Integration ready** — All pieces can be used together for Phase 10

---

## How to Run These Tests

### Quick Manual Check

```bash
cd /Users/utkarsh/Desktop/CodeLensAI

# 1. Verify files exist and have expected code
grep -n "commitSha" apps/api/src/modules/search/search.service.ts
grep -n "generateRetrievalQueries" apps/api/src/modules/search/retrieval.service.ts
grep -n "buildCodeReviewPrompt" apps/api/src/modules/ai/rag-prompt.service.ts

# 2. Type check
cd apps/api && pnpm type-check

# 3. Inspect interfaces
grep -A 10 "interface RetrievalContext" src/modules/search/retrieval.service.ts
grep -A 10 "interface RAGPromptInput" src/modules/ai/rag-prompt.service.ts
```

### Write Unit Tests (Future)

When you're ready for formal tests:

```typescript
// apps/api/src/modules/search/retrieval.service.spec.ts
describe('RetrievalService', () => {
  describe('retrieveRelevantContext', () => {
    it('should filter by commitSha', async () => {
      // Test implementation
    });
    
    it('should generate smart queries', async () => {
      // Test implementation
    });
  });
});

// apps/api/src/modules/ai/rag-prompt.service.spec.ts
describe('RAGPromptService', () => {
  describe('buildCodeReviewPrompt', () => {
    it('should include context metadata', async () => {
      // Test implementation
    });
  });
});
```

---

## What Success Looks Like

After Phase 9 validation passes:

1. ✅ All three services (Retrieval, Search, RAGPrompt) work independently
2. ✅ Can chain them together: retrieve → format → get prompt
3. ✅ Metadata is preserved and properly formatted
4. ✅ Commit filtering actually filters (no stale code)
5. ✅ Code compiles, types check, no warnings
6. ✅ Ready for Phase 10: integrate into ReviewProcessor

Then Phase 10 becomes: "Just call these services from ReviewProcessor and test E2E with real PRs."

---

## Status

**Phase 9:** Implemented ✅
**Phase 9 Validation:** Design complete, ready to execute

Next: Run validation tests, then proceed to Phase 10 if all pass.

