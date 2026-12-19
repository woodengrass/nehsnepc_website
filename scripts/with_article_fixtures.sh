#!/usr/bin/env bash
set -euo pipefail

# Run the ordinary app and editor against disposable files. Never swap
# content or generated images in a checkout that may be serving the site.
site=$(mktemp -d)
trap 'rm -rf "$site" || echo "Fixture cleanup failed: $site" >&2' EXIT
tar --exclude=.git --exclude=.agent --exclude=.next --exclude=test-results --exclude=node_modules \
  --exclude=reports --exclude="./tests/golden" --exclude=".env*" --exclude="*.tsbuildinfo" \
  --exclude="./content/articles" --exclude="./assets/articles" \
  --exclude="./public/images/generated/articles" --exclude="./public/images/generated/articles.manifest.json" \
  -cf - . | tar -C "$site" -xf -
cp -R tests/fixtures/content tests/fixtures/assets node_modules "$site/"
mkdir -p .agent/evidence test-results
ln -s "$PWD/.agent" "$site/.agent"
ln -s "$PWD/test-results" "$site/test-results"
cd "$site"
# Next otherwise launches a detached telemetry uploader at shutdown.
export NEXT_TELEMETRY_DISABLED=1
if [[ $OSTYPE == linux* ]]; then
  # Playwright signals /bin/sh, which can exit before the dev launcher
  # and its detached Next process. Adopt orphaned descendants and wait
  # for them too, keeping only the original command's exit status.
  python3 -c '
import ctypes, os, subprocess, sys

PR_SET_CHILD_SUBREAPER = 36
if ctypes.CDLL(None, use_errno=True).prctl(PR_SET_CHILD_SUBREAPER, 1, 0, 0, 0):
    raise OSError(ctypes.get_errno(), "cannot become a child subreaper")
status = subprocess.call(sys.argv[1:])
try:
    while True:
        os.wait()
except ChildProcessError:
    pass
sys.exit(status if status >= 0 else 128 - status)
' "$@"
else
  "$@"
fi
