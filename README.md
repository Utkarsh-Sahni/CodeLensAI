# CodeLensAI

AI-powered code analysis platform powered by Claude.

## Architecture

- **Frontend**: Next.js (React)
- **Backend API**: NestJS
- **Worker Service**: Node.js + BullMQ
- **Database**: PostgreSQL
- **Cache & Queue**: Redis
- **AI**: Claude API

## Project Structure

```
codelens-ai/
├── apps/
│   ├── web/          # Next.js frontend
│   ├── api/          # NestJS backend API
│   └── worker/       # Background worker service
├── packages/
│   ├── types/        # Shared TypeScript types
│   └── config/       # Shared configuration
├── infrastructure/
│   └── nginx/        # Nginx configuration
└── .github/
    └── workflows/    # CI/CD workflows
```

## Getting Started

### Prerequisites

- Node.js >= 18.0.0
- pnpm >= 8.0.0 — `corepack enable pnpm` (corepack ships with Node)
- Docker Desktop, running

If `docker` is not on your PATH after installing Docker Desktop, its CLI lives
inside the app bundle and needs linking once:

```bash
mkdir -p ~/.local/bin
for b in docker docker-credential-desktop docker-credential-osxkeychain; do
  ln -sf "/Applications/Docker.app/Contents/Resources/bin/$b" ~/.local/bin/$b
done
```

### Quick Start (5 minutes)

```bash
pnpm install
docker compose up -d
cd apps/api && cp .env.example .env  # fill in required values (see step 3 below)
pnpm prisma migrate deploy && pnpm prisma generate
cd ../.. && pnpm dev
```

**Then:** Open http://localhost:3000 and login with GitHub.

### Full Setup Instructions

See **[`LOCAL-SETUP.md`](./LOCAL-SETUP.md)** for step-by-step guide with:
- Prerequisites and Docker setup
- `.env` configuration (GitHub OAuth, secrets, Claude API, webhooks)
- Database initialization
- Testing the full flow (connect repo → open PR → review)
- Troubleshooting common issues

### Development

```bash
# Build all packages
pnpm build

# Lint all packages
pnpm lint

# Format code
pnpm format

# Type check all packages
pnpm type-check
```

## Environment Variables

See **[`LOCAL-SETUP.md`](./LOCAL-SETUP.md#step-3-configure-the-api-env)** for complete `.env` setup instructions.

Key variables:
- `DATABASE_URL` — PostgreSQL connection
- `REDIS_URL` — Redis for BullMQ queue
- `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` — OAuth credentials
- `SESSION_SECRET` — Session signing key (64 hex chars)
- `TOKEN_ENCRYPTION_KEY` — GitHub token encryption (64 hex chars)
- `ANTHROPIC_API_KEY` — Claude API key
- `PUBLIC_URL` — Public webhook URL (from `cloudflared tunnel`)
- `NEXT_PUBLIC_API_URL` — Frontend API URL

## For AI assistants

If you're using Cursor, Claude Code, or another coding agent on this repo:

- Start with [`AGENTS.md`](./AGENTS.md)
- Claude Code also loads [`CLAUDE.md`](./CLAUDE.md) automatically
- Playbooks and context rules: [`docs/AGENT-STEPS.md`](./docs/AGENT-STEPS.md), [`docs/AGENT-WORKFLOW.md`](./docs/AGENT-WORKFLOW.md)

## License

MIT

<!-- trigger review test 20260921T173752Z -->
test 2: 20260921T174442Z
test 3: 20260921T174729Z
test 4: 20260921T175228Z
no-context test: 20260921T184432Z
