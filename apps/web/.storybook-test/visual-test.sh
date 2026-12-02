#!/usr/bin/env bash
set -euo pipefail

version=$(node -p 'require("playwright/package.json").version')
driver=$(node -p 'require("node:path").dirname(require.resolve("playwright-core/package.json", { paths: [require.resolve("playwright")] }))')
container=$(docker run --detach --rm --init --platform linux/amd64 --shm-size=1g \
  --user pwuser --publish 127.0.0.1::3000 --volume "$driver:/playwright:ro" \
  "mcr.microsoft.com/playwright:v${version}-noble" \
  node /playwright/cli.js run-server --host 0.0.0.0 --port 3000)
trap 'docker stop "$container" >/dev/null' EXIT
address=$(docker port "$container" 3000/tcp)
if ! curl --fail --silent --retry 60 --retry-all-errors --retry-delay 1 --max-time 2 \
  --retry-max-time 60 "http://$address/" >/dev/null; then
  docker logs "$container" >&2
  exit 1
fi

if VITE_STORYBOOK_VISUAL_BROWSER="ws://$address/" pnpm run test:storybook --maxWorkers=2 --testTimeout=45000 "$@"; then
  exit 0
fi

# 差分が出た Story の基準画像を、変更後の画像と同じ場所にまとめる。
attachments=.vitest/attachments
if [[ -d "$attachments/src" ]]; then
  while IFS= read -r -d '' actual; do
    relative=${actual#"$attachments/"}
    cp "${relative%-actual.png}.png" "${actual%-actual.png}-reference.png"
  done < <(find "$attachments/src" -name '*-actual.png' -print0)
fi
exit 1
