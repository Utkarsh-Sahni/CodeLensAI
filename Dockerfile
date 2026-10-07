# All-in-one image: API + Worker + Web in a single container behind nginx.
#
# Why: Render's free/starter tiers bill per service, so running api/worker/web
# as three separate services costs 3x. This combines them into one Web
# Service — nginx listens on $PORT and routes to the API (bare paths like
# /auth, /health, /webhooks, /reviews, /repositories, /rag and anything
# under /api) or to Next.js (everything else). The worker has no public
# routes; it just runs alongside and processes the BullMQ queues.
#
# Trade-offs vs separate services: no independent scaling/restarts per
# process, and a crash in one (e.g. worker) is restarted by supervisord
# in-place rather than by the platform. Fine for a single small instance.

# ---- Stage 1: build everything ----
FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json ./
COPY packages ./packages
COPY apps/api ./apps/api
COPY apps/worker ./apps/worker
COPY apps/web ./apps/web

RUN npm install -g pnpm@9 && pnpm install --frozen-lockfile --prod=false

# Generate Prisma client (shared schema lives under apps/api)
RUN cd apps/api && pnpm prisma:generate

# Build workspace packages first (api/worker/web all depend on their dist output)
RUN pnpm --filter '@codelens-ai/types' --filter '@codelens-ai/rag' run build

# Build API and Worker
RUN cd apps/api && pnpm run build
RUN cd apps/worker && pnpm run build

# Build Web (standalone output)
# Left empty (default) so apps/web/src/lib/api.ts's `API_URL ?? ''` fallback
# makes every fetch a same-origin relative path — nginx then routes it to
# the API without the browser needing to know the public hostname at all.
# Only pass a real URL here if the web app is ever split back out to call an
# API on a different origin.
ARG NEXT_PUBLIC_API_URL=""
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
RUN cd apps/web && pnpm run build

# Keep only prod deps for the final image
RUN pnpm prune --prod

# ---- Stage 2: runtime ----
FROM node:20-alpine

WORKDIR /app

# nginx reverse-proxies $PORT -> api/web; supervisord runs api+worker+web+nginx
# together and restarts whichever one dies; dumb-init reaps/forwards signals;
# gettext provides envsubst, used to render the nginx config at startup since
# $PORT is only known at runtime (Render assigns it per deploy).
RUN apk add --no-cache dumb-init openssl nginx supervisor gettext

# ---- API ----
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma

# ---- Worker ----
COPY --from=builder /app/apps/worker/dist ./apps/worker/dist
COPY --from=builder /app/apps/worker/node_modules ./apps/worker/node_modules
COPY --from=builder /app/apps/worker/package.json ./apps/worker/package.json

# ---- Web (Next standalone output) ----
# .next/standalone preserves the pnpm workspace layout: server.js lands at
# web-standalone/apps/web/server.js alongside a root web-standalone/node_modules.
COPY --from=builder /app/apps/web/.next/standalone ./web-standalone
COPY --from=builder /app/apps/web/.next/static ./web-standalone/apps/web/.next/static
COPY --from=builder /app/apps/web/public ./web-standalone/apps/web/public

# ---- Proxy + process supervisor config ----
COPY infrastructure/docker/nginx.conf /etc/nginx/nginx.conf
COPY infrastructure/docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY infrastructure/docker/supervisord.conf /etc/supervisor/conf.d/supervisord.conf
COPY infrastructure/docker/docker-entrypoint.sh /docker-entrypoint.sh

RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 && \
    mkdir -p /var/lib/nginx/tmp /var/log/supervisor /run/nginx /etc/nginx/http.d /tmp && \
    chown -R nodejs:nodejs /app /var/lib/nginx /var/log/nginx /var/log/supervisor /run/nginx /etc/nginx /tmp && \
    chmod +x /docker-entrypoint.sh

USER nodejs

ENV NODE_ENV=production
# Internal ports — never published outside the container; nginx is the only
# thing Render routes traffic to, on $PORT.
ENV API_PORT=8080
ENV WEB_PORT=3000
ENV WORKER_PORT=3001

EXPOSE 10000

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:'+(process.env.PORT||10000)+'/health', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

ENTRYPOINT ["dumb-init", "--"]
CMD ["/docker-entrypoint.sh"]
