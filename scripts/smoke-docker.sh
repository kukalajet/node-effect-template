#!/usr/bin/env bash
# Runs the built image against a real PostgreSQL in an isolated Compose project:
# migrations, the API's endpoints, Caddy's headers and the API through it, the
# persistent and one-shot worker, the CLI, and migrate run again.
# Build the image first (`docker build -t node-effect-template:local .`).
set -euo pipefail
cd "$(dirname "$0")/.."

export APP_IMAGE=${APP_IMAGE:-node-effect-template:local}
export POSTGRES_DB=smoke_test POSTGRES_USER=smoke_test POSTGRES_PASSWORD=smoke_test
# The worker logs each successful pass at Debug, which wait_for_worker_pass reads.
export API_PORT=0 WEB_PORT=0 COMPOSE_PROFILES='' WORKER_POLL_INTERVAL_MS=500 LOG_LEVEL=Debug
project="node-effect-smoke-${GITHUB_RUN_ID:-$$}-${GITHUB_RUN_ATTEMPT:-1}"
compose=(docker compose --env-file .env.example -f docker-compose.yml --profile app -p "$project")

cleanup() {
  status=$?
  if [[ "$status" != 0 ]]; then
    "${compose[@]}" logs --no-color
  fi
  "${compose[@]}" down --volumes --remove-orphans
  exit "$status"
}
trap cleanup EXIT

# Fails unless a line of the response's status and headers contains the text,
# in any case.
expect_in_head() {
  local text=$1
  shift
  if ! curl --silent --show-error --output /dev/null --dump-header - "$@" | grep -i -F "$text" > /dev/null; then
    echo "Expected '$text' in the response to $*" >&2
    return 1
  fi
}

# A running container alone proves nothing: a crash-looping worker is briefly
# running before each failure.
wait_for_worker_pass() {
  for _ in {1..60}; do
    if "${compose[@]}" logs --no-color worker | grep -F "Worker user sample loaded" > /dev/null; then
      return 0
    fi
    sleep 1
  done
  echo "Timed out waiting for a successful worker pass" >&2
  return 1
}

"${compose[@]}" up -d --no-build --wait --wait-timeout 120
address=$("${compose[@]}" port api 8000)
curl --fail --silent --show-error "http://$address/health/live"
curl --fail --silent --show-error "http://$address/health/ready"
"${compose[@]}" exec -T api node scripts/smoke-api.ts

# Caddy (apps/web/Caddyfile) serves the build the image carries, index.html for
# any page of the app, and forwards /api to the API: the user smoke-api.ts
# created is there.
web="http://$("${compose[@]}" port web 8080)"
curl --fail --silent --show-error --header 'accept: text/html' "$web/users" |
  grep -F '<div id="root">' > /dev/null
curl --fail --silent --show-error "$web/api/health/ready" > /dev/null
curl --fail --silent --show-error "$web/api/users" |
  grep -F '"email":"ada@example.com"' > /dev/null

# Pages get the security headers and are checked on each load; hashed assets
# are cached for a year, and a missing one never is.
expect_in_head "connect-src 'self';" "$web/users"
expect_in_head 'cache-control: no-cache' "$web/users"
asset=$(curl --fail --silent --show-error "$web/" | sed -n -E 's|.*src="(/assets/[^"]+[.]js)".*|\1|p')
expect_in_head 'cache-control: public, max-age=31536000, immutable' "$web$asset"
expect_in_head 'HTTP/1.1 404' "$web/assets/missing-0000000.js"
expect_in_head 'cache-control: no-store' "$web/assets/missing-0000000.js"

# API responses keep the API's headers, with no-store when it sets no
# Cache-Control.
expect_in_head 'cache-control: no-store' "$web/api/users"
if curl --silent --show-error --output /dev/null --dump-header - "$web/api/users" |
  grep -i -F 'content-security-policy' > /dev/null; then
  echo "Expected no Content-Security-Policy on an API response" >&2
  exit 1
fi

# A raw path that leaves /api is the page it resolves to, not an API request.
curl --fail --silent --show-error --path-as-is "$web/api/../users" |
  grep -F '<div id="root">' > /dev/null

wait_for_worker_pass
"${compose[@]}" run --rm --no-deps worker-once
# The CLI prints the user smoke-api.ts created. -T rules out a terminal, which
# would carry its standard error into what grep reads; a pipe gets none anyway.
"${compose[@]}" run --rm --no-deps -T cli users list |
  grep -F '"email":"ada@example.com"' > /dev/null
"${compose[@]}" run --rm --no-deps migrate
echo "Docker smoke checks passed"
