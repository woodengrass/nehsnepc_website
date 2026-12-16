#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p tests/golden test-results

# Use the same x86-64 browser, system fonts, and rasterizer on Macs and CI.
docker run --rm --init --ipc=host --platform linux/amd64 \
  --user "$(id -u):$(id -g)" \
  --mount "type=bind,source=$PWD,target=/source,readonly" \
  --mount "type=bind,source=$PWD/tests/golden,target=/golden" \
  --mount "type=bind,source=$PWD/test-results,target=/artifacts" \
  --env NEXT_TELEMETRY_DISABLED=1 \
  --env NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY= \
  mcr.microsoft.com/playwright:v1.65.2-noble@sha256:d25b33f3d4d72b7cdc149823ebe8ced8df5d9cd2ceb543cfc92e1bfac071d2e5 \
  bash -euo pipefail -c '
    export HOME=$(mktemp -d)
    cd "$HOME"
    tar -C /source --exclude=.git --exclude=.agent --exclude=node_modules --exclude=.next \
      --exclude=test-results --exclude="./tests/golden" --exclude=".env*" --exclude="*.tsbuildinfo" \
      --exclude="./content/articles" --exclude="./assets/articles" \
      --exclude="./public/images/generated/articles" --exclude="./public/images/generated/articles.manifest.json" \
      -cf - . | tar -xf -
    cp -R tests/fixtures/content tests/fixtures/assets .
    npm exec --yes --package=node@24.21.0 --package=pnpm@10.15.1 -- bash -euc '"'"'
      pnpm install --frozen-lockfile
      NODE_OPTIONS="--import=$PWD/tests/visual/fixed-build-date.mjs" pnpm build
      pnpm exec playwright test -c playwright.golden.config.ts "$@"
    '"'"' bash "$@"
  ' bash "$@"
