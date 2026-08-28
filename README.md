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

### Installation

```bash
# Install dependencies
pnpm install

# Start PostgreSQL and Redis
docker compose up -d
docker compose ps          # wait for both to read "healthy"

# Apply the database migration
cd apps/api
cp .env.example .env       # then fill in the GitHub OAuth values
pnpm prisma migrate deploy
pnpm prisma generate

# Run development servers
cd ../.. && pnpm dev
```

Generate the two required secrets with `openssl rand -hex 32` each:
`SESSION_SECRET` and `TOKEN_ENCRYPTION_KEY`. The API refuses to start if
either is missing.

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

Create `.env.local` in the root directory:

```
# Database
DATABASE_URL=postgresql://codelens:codelens_dev@localhost:5432/codelens_ai

# Redis
REDIS_URL=redis://localhost:6379

# Claude API
ANTHROPIC_API_KEY=your_api_key_here

# Frontend
NEXT_PUBLIC_API_URL=http://localhost:3001
```

## For AI assistants

If you're using Cursor, Claude Code, or another coding agent on this repo:

- Start with [`AGENTS.md`](./AGENTS.md)
- Claude Code also loads [`CLAUDE.md`](./CLAUDE.md) automatically
- Playbooks and context rules: [`docs/AGENT-STEPS.md`](./docs/AGENT-STEPS.md), [`docs/AGENT-WORKFLOW.md`](./docs/AGENT-WORKFLOW.md)

## License

MIT
