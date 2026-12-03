#!/usr/bin/env bash
# Instrument a private temporary copy of the exact candidate; no tracked edits.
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
node "$W/research/pc3-s5c2/instrument-reject.mjs" "$CORE"
node "$W/research/pc3-s5c2/instrument-progress.mjs" "$CORE"
node --check "$CORE"
echo "S5C.2 REDUCED DIAGNOSTIC START"
timeout 30s node --max-old-space-size=1024 "$W/research/pc3-s5c2/reduced-diagnostic.mjs" "$RAW" 2>&1 | tee "$W/reduced.log"
grep -q '"event":"stage-enter","stage":"#/CalculateTotalValues"' "$W/reduced.log"
grep -q '"event":"execution-ok"' "$W/reduced.log"
echo "S5C.2 FULL DIAGNOSTIC START"
node --expose-gc --max-old-space-size=4096 "$W/research/pc3-s5c2/deadline-stage.mjs" "$RAW" "$PERF" "$OUT" "$4"
