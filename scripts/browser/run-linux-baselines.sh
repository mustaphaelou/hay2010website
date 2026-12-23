#!/usr/bin/env bash
# Refresh the deterministic Linux visual baselines for the card browser gate.
#
#   npm run test:browser:baselines
#
# Builds the pinned Playwright 1.66.1 noble image (scripts/browser/Dockerfile)
# and runs `npm run test:browser` inside it with UPDATE_BROWSER_BASELINES=1.
# The committed baselines under tests/browser/baselines/ are written by that
# Linux Chromium 161; a non-Linux host never refreshes them directly.
#
# On a Linux host Docker runs as root: re-own the refreshed files afterwards
# with `sudo chown -R "$(id -u):$(id -g)" tests/browser/baselines browser-artifacts`.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"

if ! command -v docker >/dev/null 2>&1; then
  echo "[baselines] docker is required for the pinned Linux baseline refresh" >&2
  exit 1
fi

image="${BROWSER_LINUX_IMAGE:-hay2010-browser-gate:local}"
docker build -f scripts/browser/Dockerfile -t "$image" .
mkdir -p tests/browser/baselines browser-artifacts

docker run --rm --ipc=host \
  -e UPDATE_BROWSER_BASELINES=1 \
  -e BROWSER_ALLOW_NONLINUX_BASELINES=0 \
  -v "$root/tests/browser/baselines:/app/tests/browser/baselines" \
  -v "$root/browser-artifacts:/app/browser-artifacts" \
  "$image" npm run test:browser

echo "[baselines] refreshed $(find tests/browser/baselines -name '*.png' | wc -l | tr -d ' ') baseline(s) in Chromium 161 (Playwright 1.66.1 noble)"
