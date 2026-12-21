#!/usr/bin/env bash
# Runs on the server (called by the CI/CD pipeline, or by hand to roll back):
#   bash deploy.sh <api-image:tag> <web-image:tag>
# Records the image tags in .env, pulls them, restarts the app and waits for it to be healthy.
set -euo pipefail
cd "$(dirname "$0")"

API_IMAGE="$1"
WEB_IMAGE="$2"
COMPOSE="docker compose -f docker-compose.yml -f docker-compose.prod.yml"

# Save the versions in .env so a server reboot keeps running the same release.
for var in API_IMAGE WEB_IMAGE; do
  value="${!var}"
  if grep -q "^${var}=" .env; then sed -i "s|^${var}=.*|${var}=${value}|" .env; else echo "${var}=${value}" >> .env; fi
done

$COMPOSE pull api web
$COMPOSE up -d --remove-orphans

echo "Waiting for the API to report healthy..."
for i in $(seq 1 30); do
  if $COMPOSE exec -T web wget -qO- http://api:4000/api/health >/dev/null 2>&1; then
    echo "Deployed ${API_IMAGE} and ${WEB_IMAGE}"
    docker image prune -f >/dev/null
    exit 0
  fi
  sleep 3
done

echo "The app did not become healthy. Recent API logs:" >&2
$COMPOSE logs --tail=50 api >&2
exit 1
