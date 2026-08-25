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
- pnpm >= 8.0.0
- Docker & Docker Compose (for services)

### Installation

```bash
# Install dependencies
pnpm install

# Start development services
docker-compose up -d

# Run development servers
pnpm dev
```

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

## License

MIT
