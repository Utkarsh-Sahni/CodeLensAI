# CodeLensAI — Architecture

One-page overview. Read this instead of exploring multiple modules.

## Apps

| App | Path | Role |
|-----|------|------|
| Web | `apps/web` | Next.js UI — login, dashboard |
| API | `apps/api` | NestJS — auth, repos, webhooks, queue |
| Worker | `apps/worker` | BullMQ consumer — Claude reviews |
| Types | `packages/types` | Shared contracts (`ReviewJobData`, enums) |

## Data model (Prisma)

```
User
 ├── GitHubAccount   (1:1)
 └── Repository      (1:N)
        └── PullRequest  (1:N)
               └── Review    (1:N, unique per commitSha)
                      └── Finding  (1:N)
```

Cascade delete from User down. See `apps/api/prisma/schema.prisma` for constraints.

## Review pipeline

```
GitHub PR event
  → POST /webhooks/github (HMAC verify per-repo secret)
  → WebhooksService: upsert PullRequest + Review (idempotent)
  → ReviewQueueService: enqueue ReviewJobData to Redis ("review" queue)
  → Worker: PENDING → IN_PROGRESS → COMPLETED | FAILED
  → processReview(): fetch diff → Claude → parse → Finding rows
  → (Day 5) post review comment on GitHub
```

**Idempotency:** Webhook redelivery must not duplicate rows. Review is unique on `(pullRequestId, commitSha)`.

**Reviewable PR actions:** `opened`, `reopened`, `synchronize`. Others update state only.

## Auth model

- Session = signed JWT in HTTP-only cookie (`codelens_session`). No tokens in frontend.
- GitHub OAuth tokens encrypted at rest (AES-256-GCM). Never returned by API.
- Protected API routes use `SessionGuard` + `@CurrentUserId()`.
- Webhook endpoint is public; trust is HMAC-only.

Details: `docs/day-2-auth.md`

## Infrastructure (local dev)

- PostgreSQL + Redis via `docker compose up -d`
- API :3001, Web :3000
- Webhooks need `PUBLIC_URL` (tunnel) — GitHub cannot reach localhost

## Key files by concern

| Concern | File |
|---------|------|
| Webhook handler | `apps/api/src/modules/webhooks/webhooks.service.ts` |
| Queue enqueue | `apps/api/src/modules/reviews/review-queue.service.ts` |
| Worker entry | `apps/worker/src/main.ts` |
| Claude + findings | `apps/worker/src/review-processor.ts` |
| PR diff fetch | `apps/api/src/modules/repositories/repositories.service.ts` |
| GitHub API | `apps/api/src/modules/github/github-api.service.ts` |
