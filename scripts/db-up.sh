#!/usr/bin/env bash
set -euo pipefail

podman-compose -f compose.yaml up -d

for _ in $(seq 1 30); do
  if podman exec kos-platform-db pg_isready -U kos -d kos_platform >/dev/null 2>&1; then
    echo "PostgreSQL is ready on 127.0.0.1:5433"
    exit 0
  fi
  sleep 1
done

echo "PostgreSQL container did not become ready within 30 seconds" >&2
exit 1
