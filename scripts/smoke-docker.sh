#!/usr/bin/env bash
# Runs the built image against a real PostgreSQL in an isolated Compose project:
# migrations, the API's endpoints, the web server, CORS for the web app's
# origin, the persistent and one-shot worker, the CLI, and migrate run again.
# Build the image first (`docker build -t node-effect-template:local .`).
set -euo pipefail
cd "$(dirname "$0")/.."

export APP_IMAGE=${APP_IMAGE:-node-effect-template:local}
export POSTGRES_DB=smoke_test POSTGRES_USER=smoke_test POSTGRES_PASSWORD=smoke_test
export WEB_ORIGIN=http://127.0.0.1:8080 PUBLIC_API_URL=http://127.0.0.1:8000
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

# Waits for the persistent worker to log a successful pass. A running container
# alone proves nothing: a crash-looping worker is briefly running before each
# failure.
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

# The web server hands the page the API URL and serves the build the image
# carries, index.html for any page of the app.
web_address=$("${compose[@]}" port web 8080)
curl --fail --silent --show-error "http://$web_address/config.json" |
  grep -F "\"apiUrl\":\"$PUBLIC_API_URL\"" > /dev/null
curl --fail --silent --show-error --header 'accept: text/html' "http://$web_address/users" |
  grep -F '<div id="root">' > /dev/null

# The API allows the web app's origin.
curl --fail --silent --show-error --dump-header - --output /dev/null \
  --request OPTIONS --header "origin: $WEB_ORIGIN" \
  --header 'access-control-request-method: POST' "http://$address/users" |
  grep -i -F "access-control-allow-origin: $WEB_ORIGIN" > /dev/null

wait_for_worker_pass
"${compose[@]}" run --rm --no-deps worker-once
# The CLI prints the user smoke-api.ts created. -T rules out a terminal, which
# would carry its standard error into what grep reads; a pipe gets none anyway.
"${compose[@]}" run --rm --no-deps -T cli users list |
  grep -F '"email":"ada@example.com"' > /dev/null
"${compose[@]}" run --rm --no-deps migrate
echo "Docker smoke checks passed"
