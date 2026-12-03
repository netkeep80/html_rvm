#!/usr/bin/env bash
set -euo pipefail
umask 077
ROOT="$(realpath "$(dirname "$0")/../..")"
RAW="$(realpath "$1")"
PERF="$(realpath "$2")"
OUT="$(realpath -m "$3")"
W="$(mktemp -d)"
trap 'rm -rf "$W"' EXIT
cp -a "$ROOT/research" "$ROOT/src" "$ROOT/package.json" "$W/"
CORE="$W/research/pc2/a1-contextual-json.mjs"
test "$(git hash-object "$CORE")" = "$(git -C "$ROOT" rev-parse HEAD:research/pc2/a1-contextual-json.mjs)"
node "$W/research/pc3-s6a/instrument-stage.mjs" "$CORE"
node "$W/research/pc3-s5c3/instrument-progress.mjs" "$CORE"
node --check "$CORE"
DEADLINE="$W/research/pc3-s5c1/deadline.mjs"
test "$(git hash-object "$DEADLINE")" = "$(git -C "$ROOT" rev-parse HEAD:research/pc3-s5c1/deadline.mjs)"
node "$W/research/pc3-s5c3/instrument-worker-error.mjs" "$DEADLINE"
node --check "$DEADLINE"
node --expose-gc --max-old-space-size=4096 "$W/research/pc3-s6a/deadline-stage.mjs" "$RAW" "$PERF" "$OUT" "$4"
