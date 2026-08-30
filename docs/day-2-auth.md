# Day 2 — Database + GitHub Authentication

## What was built

### Task 2.1 — Database schema

Six models in `apps/api/prisma/schema.prisma`:

```
User
 ├── GitHubAccount   (1:1, unique userId)
 └── Repository      (1:N)
        └── PullRequest  (1:N)
               └── Review    (1:N)
                      └── Finding  (1:N)
```

Enums: `ReviewStatus`, `FindingSeverity`, `FindingCategory`, `PullRequestState`.

Notable constraints:

| Constraint | Why |
| --- | --- |
| `GitHubAccount.githubUserId` unique | GitHub's numeric id is stable across username changes |
| `GitHubAccount.userId` unique | Enforces the 1:1 with User |
| `Repository @@unique([ownerId, githubRepoId])` | A user connects a repo at most once |
| `PullRequest @@unique([repositoryId, number])` | PR numbers are per-repo, not global |
| `Review @@unique([pullRequestId, commitSha])` | One review per commit; re-review updates in place |

All child relations use `onDelete: Cascade`, so deleting a User removes their
entire tree.

The migration SQL is committed at
`prisma/migrations/20260825000000_init/migration.sql` (199 lines: 6 tables,
4 enums, 5 foreign keys, 20 indexes). It was generated with
`prisma migrate diff` and the schema passes `prisma validate`.

### Tasks 2.2–2.3 — GitHub OAuth + session

Endpoints:

| Method | Path | Auth | Behavior |
| --- | --- | --- | --- |
| GET | `/auth/github` | — | Sets a single-use `state` cookie, redirects to GitHub |
| GET | `/auth/github/callback` | — | Verifies `state`, exchanges code, upserts user, sets session, redirects to `/dashboard` |
| GET | `/auth/me` | session | Returns the current user (no tokens) |
| POST | `/auth/logout` | — | Clears the session cookie |

Security decisions:

- **Session is an HTTP-only cookie** holding a signed JWT whose only claim is
  the user id. `httpOnly: true`, `sameSite: 'lax'`, `secure` in production.
- **GitHub tokens never leave the server.** They are AES-256-GCM encrypted at
  rest (`CryptoService`) and never appear in any API response. `/auth/me`
  selects an explicit field list, so a token cannot leak by accident.
- **OAuth CSRF protection** via a random 32-byte `state` in its own short-lived
  HTTP-only cookie, compared with `timingSafeEqual` on callback.
- **No token in `localStorage`, `sessionStorage`, or frontend state** — the web
  app only ever calls `fetch(..., { credentials: 'include' })`.
- **Config fails fast**: missing `SESSION_SECRET`, `GITHUB_CLIENT_ID`,
  `GITHUB_CLIENT_SECRET`, or `TOKEN_ENCRYPTION_KEY` throws at boot rather than
  at first login.

### Task 2.4 — Frontend login

`/login` renders the CodeLens AI card with a **Continue with GitHub** button.
It is a plain `<a href>`, not `fetch()` — the OAuth flow must be a top-level
browser navigation. Callback errors come back as `?error=` and render inline.

`/dashboard` calls `/auth/me` on mount and redirects to `/login` when
unauthenticated.

## Not yet verified

`pnpm`, `docker`, and the project's dependencies are not installed in this
environment, so the following have **not** been run end-to-end:

- `prisma migrate dev` against a live PostgreSQL
- The full browser login flow against real GitHub credentials
- TypeScript compilation of the API and web apps

The schema was validated independently with a standalone Prisma install.

## To run it

```bash
# 1. Install the toolchain
brew install pnpm            # or: npm install -g pnpm
# Install Docker Desktop for the postgres/redis services

# 2. Install dependencies
pnpm install

# 3. Create a GitHub OAuth App
#    https://github.com/settings/developers -> New OAuth App
#      Homepage URL:            http://localhost:3000
#      Authorization callback:  http://localhost:8080/auth/github/callback

# 4. Configure the API environment
cp apps/api/.env.example apps/api/.env
# Fill in GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET, then generate secrets:
openssl rand -hex 32   # -> SESSION_SECRET
openssl rand -hex 32   # -> TOKEN_ENCRYPTION_KEY

# 5. Start services and apply the migration
docker compose up -d
docker compose ps                       # both should be "healthy"
cd apps/api && pnpm prisma migrate dev  # applies the committed init migration
pnpm prisma generate

# 6. Run both apps
pnpm dev
```

Then walk the checkpoint: open `http://localhost:3000/login`, click
**Continue with GitHub**, authorize, and confirm you land on `/dashboard` with
your GitHub avatar and name in the nav. Verify in `psql` that a `users` row and
a `github_accounts` row were created, and that `github_accounts.accessToken`
is ciphertext rather than a readable `gho_…` token.
