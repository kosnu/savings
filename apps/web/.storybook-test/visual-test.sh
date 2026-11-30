#!/usr/bin/env bash
set -euo pipefail

# Git、依存関係、Vitest は呼び出し元で実行し、描画環境だけを固定する。
version=$(node -p 'require("playwright/package.json").version')
container=$(docker run --detach --rm --init --platform linux/amd64 --shm-size=1g \
  --user pwuser --publish 127.0.0.1::3000 \
  "mcr.microsoft.com/playwright:v${version}-noble" \
  npx --yes "playwright@${version}" run-server --host 0.0.0.0 --port 3000)
trap 'docker stop "$container" >/dev/null' EXIT
address=$(docker port "$container" 3000/tcp)
if ! curl --fail --silent --retry 90 --retry-all-errors --retry-delay 1 \
  --max-time 2 --retry-max-time 90 "http://$address/" >/dev/null; then
  docker logs "$container" >&2
  exit 1
fi

VITE_STORYBOOK_VISUAL_BROWSER="ws://$address/" pnpm run test:storybook --testTimeout=45000 "$@"
