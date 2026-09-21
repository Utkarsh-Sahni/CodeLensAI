# CodeLensAI: Complete Roadmap (Phases 1-13)

## Days 1-6: Foundation (✅ Complete)

| Phase | Task | Status |
|-------|------|--------|
| 1 | Project Setup (Next.js, NestJS, Docker) | ✅ |
| 2 | Database + GitHub OAuth | ✅ |
| 3 | GitHub Webhooks | ✅ |
| 4 | BullMQ Review Queue | ✅ |
| 5 | Claude Integration | ✅ |
| 6 | Dashboard & Polish | ✅ |

**Result:** Functional end-to-end system. GitHub PRs → Claude reviews → Database findings.

---

## Phases 7-10: RAG System (✅ Designed, Implementing Phase 9)

### Phase 7: PR-Aware Retrieval Service ✅
**Goal:** Smart query generation instead of random search

- Analyze changed files in PR
- Extract function names, keywords, patterns
- Generate 6-15 targeted queries
- Return ranked RetrievalContext[]

**Files:** `search/retrieval.service.ts`

**Why:** Random "auth" search might find 100 things. PR-aware search finds what matters.

---

### Phase 8: RAG Prompt Enhancement ✅
**Goal:** Format context so Claude can cite it

- Group chunks by file path
- Add symbol names, types, line numbers
- Include relevance scores (0-100%)
- Instructions: cite your sources

**Files:** `ai/rag-prompt.service.ts`

**Why:** Without metadata, Claude hallucinates code locations.

---

### Phase 9: Commit-Aware Filtering ✅
**Goal:** Prevent reviewing against stale code

- Filter retrieval by `{ commitSha }`
- Raw SQL: `WHERE rd.commitSha = $N`
- Multi-commit support (base + main)

**Files:** `search/search.service.ts` (updated)

**Why:**
```
Monday:  Commit A → UserService v1 indexed
Tuesday: Commit B → UserService v2 (breaking change)
Friday:  PR at base=A

Old way: Returns UserService (v1 or v2?) ❌
New way: Returns UserService v1 only ✅
```

---

### Phase 10: ReviewProcessor Integration ⏳
**Goal:** Tie all pieces together end-to-end

- Extract PR metadata (baseSha, headSha, diff, files)
- Call: RetrievalService → RAGPromptService → Claude
- Test E2E with real PRs
- Measure improvement vs non-RAG reviews

**Files:** `worker/review-processor.ts` (update)

**Dependencies:** Phase 9 validation must pass

**Timeline:** After Phase 9 is proven

---

## Phases 11-13: Production Optimization (🔮 Designed, Not Implemented)

### Phase 11: Asynchronous Ingestion ⏳
**Goal:** Non-blocking repository indexing

**Before:**
```
POST /ingestion/start → wait 30s → re-index → response
```

**After:**
```
POST /ingestion/start → enqueue job → return (202 Accepted)
                                    ↓
                          Background indexing
                                    ↓
GET /ingestion/status → check progress
```

**Impact:** User gets immediate response. Progress tracking.

**Files:** `ingestion.controller.ts` + worker update

**Effort:** ~2 lines of code

---

### Phase 12: Incremental Updates ⏳
**Goal:** Only re-index changed files

**Before:**
```
Repository with 50,000 chunks
Change 50 files
→ Re-embed all 50,000 ❌
Cost: $5
Time: 2 minutes
```

**After:**
```
Repository with 50,000 chunks
Change 50 files
→ Re-embed only ~1,500 (30 chunks × 50 files) ✅
Cost: $0.15
Time: 15 seconds
```

**How:** Compare file SHA. Skip unchanged files.

**Schema support:** Already have `fileSha` field

**Effort:** ~10 lines of code

**Savings:** 97% cost reduction, 8x faster

---

### Phase 13: Caching Strategy ⏳
**Goal:** Prevent redundant API calls and embeddings

**What to cache:**
1. **Embeddings** — by content hash (1-year TTL)
2. **Repo status** — (5-min TTL)
3. **Search results** — (1-day TTL)
4. **Job state** — (1-hour TTL)

**Example:**
```
Same code fragment appears in 50 files
Without cache: Generate 50 embeddings
With cache: Generate 1, reuse 49
Savings: 49 × $0.01 = $0.49 per PR
```

**Infrastructure:** Redis already available

**Effort:** ~15 lines per cache key

**ROI:** 50%+ fewer API calls

---

## Overall Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      GitHub.com                             │
└──────────────────────┬──────────────────────────────────────┘
                       │
        ┌──────────────┴──────────────┐
        │                             │
        ▼ (PR webhook)                ▼ (repo webhook)
   ┌──────────────┐           ┌──────────────────┐
   │ Review Queue │           │ Indexing Queue   │
   └──────┬───────┘           └────────┬─────────┘
        ▼                            ▼
   ┌─────────────────┐      ┌──────────────────┐
   │ ReviewProcessor │      │ IndexingWorker   │
   │                 │      │ (Phase 11+)      │
   ├─────────────────┤      ├──────────────────┤
   │ Retrieval (P7) │────→  │ FileReader       │
   │ RAGPrompt (P8) │      │ Chunking         │
   │ CommitFilter(P9)│     │ Embeddings       │
   └────────┬────────┘      └────────┬─────────┘
            │                         │
            ▼                         ▼
   ┌──────────────────────────────────────┐
   │   Claude (PR Review)                 │
   └────────┬─────────────────────────────┘
            │
   ┌────────▼─────────────────────────────┐
   │        PostgreSQL + pgvector         │
   │                                      │
   │ repository_documents (indexed files) │
   │ document_chunks (semantic units)     │
   │ reviews (PR findings)                │
   │ findings (issues identified)         │
   │                                      │
   │ + Redis cache (Phase 13)             │
   └──────────────────────────────────────┘
```

---

## Implementation Order

### Must Do First (Phases 7-10)
1. **Phase 7:** RetrievalService (smart queries)
2. **Phase 8:** RAGPromptService (formatted context)
3. **Phase 9:** SearchService commit filtering (correct version)
4. **Phase 10:** ReviewProcessor integration (E2E test)

*Reason:* Prove RAG concept works before optimizing.

### Then Optimize (Phases 11-13)
1. **Phase 11:** Async ingestion (better UX)
2. **Phase 12:** Incremental updates (cost reduction)
3. **Phase 13:** Caching (performance)

*Reason:* Only optimize what's proven to work.

---

## What's Ready Now

| Component | Status | Phase |
|-----------|--------|-------|
| GitHub OAuth | ✅ Complete | 2 |
| PR ingestion | ✅ Complete | 4-6 |
| Claude calls | ✅ Complete | 5 |
| Chunking + embeddings | ✅ Complete | 4 |
| RetrievalService | ✅ Complete | 7 |
| RAGPromptService | ✅ Complete | 8 |
| Commit filtering | ✅ Complete | 9 |
| ReviewProcessor calls RAG | ⏳ Phase 10 | 10 |
| Async ingestion | 🔮 Design done | 11 |
| Incremental updates | 🔮 Design done | 12 |
| Caching | 🔮 Design done | 13 |

---

## Success Metrics

### Phase 10 (RAG Integration)
- ✅ PR reviews include retrieved context
- ✅ Claude cites specific code locations
- ✅ Finding accuracy improves vs non-RAG
- ✅ No hallucinated code references

### Phase 11-13 (Optimization)
- ✅ Indexing completes in <1 minute (was 2+ min)
- ✅ Changed files only (not all) indexed
- ✅ Embedding cost per PR < $0.50 (was $5)
- ✅ Status checks don't hit database

---

## Quick Reference

**Current:** Phases 7-9 implemented ✅
**Next:** Phase 10 integration ⏳
**Later:** Phases 11-13 optimization 🔮

**Key files:** 
- `search/retrieval.service.ts` (Phase 7)
- `ai/rag-prompt.service.ts` (Phase 8)
- `search/search.service.ts` (Phase 9)
- `worker/review-processor.ts` (Phase 10 - TBD)

**Documentation:**
- `SESSION_SUMMARY.md` — This session recap
- `RAG_ARCHITECTURE_SUMMARY.md` — Complete system design
- `PHASE9_VALIDATION_PLAN.md` — How to test Phase 9
- `PHASE10_RERANKING_DESIGN.md` — Phase 10 notes
- `PHASES11-13_WORKER_OPTIMIZATION.md` — Production roadmap

---

## Why This Breakdown Works

1. **Phases 7-10 answer:** "Does RAG help code reviews?"
2. **Phases 11-13 answer:** "Can we scale it cheaply?"

Separate them. Prove RAG first. Optimize later.

Each phase is:
- **Independent:** Can be tested separately
- **Incremental:** Builds on previous phases
- **Low-risk:** Backward compatible
- **Measurable:** Success criteria clear

---

**Status:** 
- ✅ Phases 1-9: Complete
- ⏳ Phase 10: Ready to implement (after validation)
- 🔮 Phases 11-13: Designed, not yet needed
- 🎯 Next: Phase 10 integration & testing
