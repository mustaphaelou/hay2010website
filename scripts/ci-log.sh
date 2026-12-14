#!/usr/bin/env bash
set -euo pipefail
export XDG_CACHE_HOME="${XDG_CACHE_HOME:-${TMPDIR:-/tmp}/gh-cache}"
mkdir -p "${XDG_CACHE_HOME}"
exec gh run view "$@"
