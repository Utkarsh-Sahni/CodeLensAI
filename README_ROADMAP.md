# CodeLensAI Documentation Index

Start here to understand the product vision and technical roadmap.

---

## 🎯 Quick Start (3 minutes)

**What is CodeLensAI?**
→ Read: `COMPLETE_ROADMAP.md` (Overview section)

**What was built this session?**
→ Read: `SESSION_SUMMARY.md` (Quick reference)

**What's the architecture?**
→ Read: `RAG_ARCHITECTURE_SUMMARY.md` (Complete system diagram)

---

## 📋 Complete Roadmap (13 Phases)

**Overview:** `COMPLETE_ROADMAP.md`
- All 13 phases explained
- Architecture diagram
- Timeline and dependencies
- What's ready vs what's next

---

## 🧠 RAG System (Phases 7-10)

### Implementation Complete ✅

**Phase 7: PR-Aware Retrieval**
- File: `search/retrieval.service.ts`
- Purpose: Generate smart queries from PR changes
- Status: ✅ Complete

**Phase 8: RAG Prompt Enhancement**
- File: `ai/rag-prompt.service.ts`
- Purpose: Format context with metadata for Claude
- Status: ✅ Complete

**Phase 9: Commit-Aware Filtering**
- File: `search/search.service.ts` (updated)
- Purpose: Filter retrieval by commit SHA (prevent stale reviews)
- Status: ✅ Complete
- Guide: `PHASE9_VALIDATION_PLAN.md` (how to test)

### Design Complete ⏳

**Phase 10: ReviewProcessor Integration**
- Purpose: Tie all pieces together end-to-end
- Status: ⏳ Design complete, ready to implement
- Guide: `PHASE10_RERANKING_DESIGN.md` (includes reranking notes)

---

## 🚀 Production Optimization (Phases 11-13)

Designed but not yet implemented. For scaling after Phase 10 validation.

**Phase 11: Async Ingestion**
- Non-blocking indexing (return 202, process in background)
- Effort: ~2 lines of code
- Guide: `PHASES11-13_WORKER_OPTIMIZATION.md`

**Phase 12: Incremental Updates**
- Only re-index changed files
- Cost reduction: 97% (embed 1.5K chunks vs 50K)
- Effort: ~10 lines of code
- Guide: `PHASES11-13_WORKER_OPTIMIZATION.md`

**Phase 13: Caching Strategy**
- Cache embeddings, search results, status
- API reduction: 50%+ fewer calls
- Effort: ~15 lines per cache key
- Guide: `PHASES11-13_WORKER_OPTIMIZATION.md`

---

## 📚 Detailed Guides

| Document | Purpose | Read If... |
|----------|---------|-----------|
| `COMPLETE_ROADMAP.md` | Overview of all 13 phases | You want the big picture |
| `SESSION_SUMMARY.md` | This session's work | You want a quick recap |
| `RAG_ARCHITECTURE_SUMMARY.md` | Complete system design (550 lines) | You're building/extending RAG |
| `RAG_QUICK_REFERENCE.md` | Developer quick lookup | You're coding RAG features |
| `PHASE_ROADMAP_CLARIFICATION.md` | Phases 7-11 breakdown | You need clarity on naming |
| `PHASE9_STATUS.md` | What Phase 9 implements | You want Phase 9 details |
| `PHASE9_VALIDATION_PLAN.md` | How to test Phase 9 | You're validating Phase 9 |
| `PHASE10_RERANKING_DESIGN.md` | Phase 10 design + reranking | You're designing Phase 10 |
| `PHASES11-13_WORKER_OPTIMIZATION.md` | Production optimization | You're scaling the system |

---

## 🔍 Key Files (Implementation)

### New Services (Phase 7-8)
- `apps/api/src/modules/search/retrieval.service.ts` — Smart query generation + retrieval orchestration
- `apps/api/src/modules/ai/rag-prompt.service.ts` — Format context for Claude

### Updated Services (Phase 9)
- `apps/api/src/modules/search/search.service.ts` — Commit-aware filtering
- `apps/api/src/modules/search/search.module.ts` — Export RetrievalService
- `apps/api/src/modules/ai/ai.module.ts` — Provide RAGPromptService

### To Update (Phase 10)
- `apps/worker/src/review-processor.ts` — Call all three RAG services

---

## ⚡ Next Steps

### Immediate (Today)
1. Run Phase 9 validation tests (see `PHASE9_VALIDATION_PLAN.md`)
2. Verify all 7 tests pass
3. Document any issues

### Then (This Week)
1. Implement Phase 10: ReviewProcessor integration
2. Test E2E with real PRs
3. Measure improvement vs non-RAG reviews

### Later (Next Weeks)
1. Implement Phase 11: Async ingestion
2. Implement Phase 12: Incremental updates
3. Implement Phase 13: Caching

---

## 💡 Key Insights

### RAG (Phases 7-10)
> RAG is about giving Claude the right information at the right time. Not more code. Not all code. Not random code. Just the code that's relevant to what changed, in the version it existed when the PR was opened.

### Commit Tracking (Phase 9)
> The critical innovation: filter retrieval by commit SHA to prevent reviewing against stale code versions.

### Optimization (Phases 11-13)
> Prove RAG works first (Phases 7-10), then scale it (Phases 11-13). Don't optimize what you haven't validated yet.

---

## 🎓 Learning Path

**1. Understand the problem:**
→ Read: `COMPLETE_ROADMAP.md` (Phases 7-10 section)

**2. Understand the solution:**
→ Read: `RAG_ARCHITECTURE_SUMMARY.md` (why commit tracking matters)

**3. See what's implemented:**
→ Read: `SESSION_SUMMARY.md` + `PHASE9_STATUS.md`

**4. Learn how to test it:**
→ Read: `PHASE9_VALIDATION_PLAN.md`

**5. Learn what's next:**
→ Read: `PHASE10_RERANKING_DESIGN.md`

**6. Learn about scaling:**
→ Read: `PHASES11-13_WORKER_OPTIMIZATION.md`

---

## 📊 Current Status

| Aspect | Status | Phase |
|--------|--------|-------|
| **Code** | Implemented | 7-9 |
| **Tests** | Plan created | 9 |
| **Integration** | Design complete | 10 |
| **Optimization** | Design complete | 11-13 |
| **Production** | Ready after Phase 10 | - |

---

## 🔗 File Structure

```
CodeLensAI/
├── README_ROADMAP.md                      ← You are here
├── COMPLETE_ROADMAP.md                    (13-phase overview)
├── SESSION_SUMMARY.md                     (this session's work)
├── RAG_ARCHITECTURE_SUMMARY.md            (complete system)
├── RAG_QUICK_REFERENCE.md                 (developer lookup)
├── PHASE_ROADMAP_CLARIFICATION.md         (naming clarification)
├── PHASE9_STATUS.md                       (Phase 9 details)
├── PHASE9_VALIDATION_PLAN.md              (testing plan)
├── PHASE10_RERANKING_DESIGN.md            (Phase 10 design)
├── PHASES11-13_WORKER_OPTIMIZATION.md     (scaling roadmap)
│
└── apps/api/src/modules/
    ├── search/
    │   ├── retrieval.service.ts           (Phase 7 - NEW)
    │   ├── search.service.ts              (Phase 9 - UPDATED)
    │   └── search.module.ts               (UPDATED)
    └── ai/
        ├── rag-prompt.service.ts          (Phase 8 - NEW)
        └── ai.module.ts                   (UPDATED)
```

---

## ❓ FAQs

**Q: What should I read first?**
A: `COMPLETE_ROADMAP.md` (5 min) then `SESSION_SUMMARY.md` (3 min)

**Q: What code should I look at?**
A: `retrieval.service.ts`, `search.service.ts`, `rag-prompt.service.ts`

**Q: How do I validate Phase 9 works?**
A: Follow `PHASE9_VALIDATION_PLAN.md` (7 tests)

**Q: What's Phase 10?**
A: Integration of Phase 7-9 into ReviewProcessor. See `PHASE10_RERANKING_DESIGN.md`

**Q: Should I implement Phases 11-13 now?**
A: No. First prove Phases 7-10 work. Optimize later.

**Q: Why the emphasis on commit tracking?**
A: Without it, you review code against stale versions → false findings. This is critical.

**Q: What's the difference between vector search and retrieval?**
A: Vector search finds similar code. Retrieval (Phase 7) finds code relevant to the PR.

**Q: Can I use this with other LLMs?**
A: Yes. The RAG system (Phases 7-10) is LLM-agnostic. Just replace Claude.

---

**Last Updated:** This session
**Status:** Phases 1-9 complete, Phase 10 ready, Phases 11-13 designed
**Next:** Phase 10 implementation
