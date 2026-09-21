#!/bin/bash
set -e

# Build once
echo "🔨 Building API..."
pnpm build

# Run the app and rebuild on changes
echo "🚀 Starting API..."
node dist/apps/api/src/main.js &
APP_PID=$!

# Watch for changes
echo "👀 Watching for changes..."
pnpm exec chokidar "src/**/*.ts" --initial=false -c "pnpm build && kill $APP_PID 2>/dev/null; node dist/apps/api/src/main.js &"

trap "kill $APP_PID 2>/dev/null || true" EXIT
wait
