#!/usr/bin/env bash
set -uo pipefail
log=playwright-install.log
if npx playwright install --with-deps chromium 2>&1 | tee "$log"; then
  exit 0
fi
echo 'Playwright-managed Chromium install failed; checking preinstalled Chrome.' | tee -a "$log"
if command -v google-chrome >/dev/null 2>&1; then
  echo 'PLAYWRIGHT_CHROMIUM_CHANNEL=chrome' >> "${GITHUB_ENV:-/dev/null}"
  echo 'Fallback selected: runner Chrome.' | tee -a "$log"
  exit 0
fi
cat "$log"
exit 1
