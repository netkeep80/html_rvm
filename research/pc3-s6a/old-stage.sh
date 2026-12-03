#!/usr/bin/env bash
# Private stage-specific snapshot using accepted Oracle A observational hooks.
set -euo pipefail
umask 077
export LC_ALL=C.UTF-8
SRC="$(realpath "$1")"
OUT="$2"
EVID="$(realpath "$(dirname "$0")/../pc3-oracle-a")"
W="$(mktemp -d)"
trap 'rm -rf "$W"' EXIT
test "$(git -C "$SRC" rev-parse HEAD)" = 9d5f2000aba2c2ece0121f1d6bc84721a8728e7a
test "$(git -C "$SRC" rev-parse HEAD^{tree})" = 38c6093318d4367ccb844961c92af517901e602e
test "$(git -C "$SRC" hash-object 'modules/console/test/#.json')" = 59e29c60fe8e12f484f2d5da53719c1de5eb3e6a
test "$(git -C "$SRC" hash-object modules/console/test/performance.json)" = a4d567df6de219db20d6e71739e2218292bcd097
cp -a "$SRC" "$W/legacy"
L="$W/legacy"
python3 "$EVID/instrument.py" "$L" "$EVID"
python3 "$(dirname "$0")/instrument-clock.py" "$L"
cat "$EVID/runner.inc" >> "$L/modules/console/test/main.cpp"
cmake -S "$L" -B "$W/build" -DCMAKE_BUILD_TYPE=Release -DENABLE_VOCABULARY=OFF
cmake --build "$W/build" --target rmvm.test --parallel 2
mkdir -p "$W/probe/corpus"
cp -a "$L/modules/console/test/." "$W/probe/corpus/"
python3 "$EVID/fsdiff.py" "$W/probe/corpus" "$W/probe/fs.json" before
if ! (cd "$W/probe/corpus"; PC3_OUT="$W/probe" "$W/build/modules/console/test/rmvm.test" '--test-case=PC3 native oracle A') >"$W/raw.log" 2>&1; then
 echo "S5C.3 native old stage capture FAILED (raw diagnostic withheld)";exit 1
fi
python3 "$EVID/fsdiff.py" "$W/probe/corpus" "$W/probe/fs.json" after
for x in result.json stage-4.json stage-5.json trace.json clock.jsonl fs-delta.json; do
 test -s "$W/probe/$x"
 cp "$W/probe/$x" "$OUT/$x"
done
echo "S6a native old complete execution captured privately"
