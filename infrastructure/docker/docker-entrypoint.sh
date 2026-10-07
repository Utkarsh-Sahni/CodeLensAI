#!/bin/sh
set -e

# Render sets $PORT at runtime (it varies per deploy/plan), so the nginx
# config can't hardcode it at build time — render the template here instead.
export PORT="${PORT:-10000}"
export API_PORT="${API_PORT:-8080}"
export WEB_PORT="${WEB_PORT:-3000}"
export WORKER_PORT="${WORKER_PORT:-3001}"

envsubst '${PORT} ${API_PORT} ${WEB_PORT}' \
  < /etc/nginx/templates/default.conf.template \
  > /etc/nginx/http.d/default.conf

exec supervisord -c /etc/supervisor/conf.d/supervisord.conf
