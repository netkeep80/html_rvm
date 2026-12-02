#!/usr/bin/env bash
set -euo pipefail
umask 077
export LC_ALL=C.UTF-8
SRC="$(realpath "$1")"
EVID="$(realpath "$(dirname "$0")")"
W="$(mktemp -d)"
trap 'rm -rf "$W"' EXIT
test "$(git -C "$SRC" rev-parse HEAD)" = 9d5f2000aba2c2ece0121f1d6bc84721a8728e7a
test "$(git -C "$SRC" rev-parse HEAD^{tree})" = 38c6093318d4367ccb844961c92af517901e602e
test "$(git -C "$SRC" rev-parse HEAD:modules/console/test)" = 91876c9162327a18748c9eb6758cad1fdeaba9c2
test "$(git -C "$SRC" hash-object 'modules/console/test/#.json')" = 59e29c60fe8e12f484f2d5da53719c1de5eb3e6a
test "$(git -C "$SRC" hash-object modules/console/test/performance.json)" = a4d567df6de219db20d6e71739e2218292bcd097
test -z "$(git -C "$SRC" status --porcelain)"
echo "PC3 pinned source and both raw blob hashes EXACT"
c++ --version | head -n 1
cmake --version | head -n 1
# All subsequent source changes are inside the private temporary copy.
cp -a "$SRC" "$W/legacy"
L="$W/legacy"; B="$W/build"
cmake -S "$L" -B "$B" -DCMAKE_BUILD_TYPE=Release -DENABLE_VOCABULARY=OFF
cmake --build "$B" --target rmvm.test --parallel 2
BIN="$B/modules/console/test/rmvm.test"
for p in untouched baseline probe; do
  mkdir -p "$W/$p/corpus"
  cp -a "$L/modules/console/test/." "$W/$p/corpus/"
done
# Keep private payloads out of public action logs, including diagnostic exceptions.
if ! (cd "$W/untouched/corpus"; "$BIN") >"$W/untouched/raw.log" 2>&1; then
  echo "PC3 untouched legacy run FAILED (raw diagnostic withheld)";exit 1
fi
grep -E 'test cases:|assertions:|Status:' "$W/untouched/raw.log"
grep -Eq 'test cases: *5 *\| *5 passed' "$W/untouched/raw.log"
grep -Eq 'assertions: *32 *\| *32 passed' "$W/untouched/raw.log"
cat "$EVID/runner.inc" >> "$L/modules/console/test/main.cpp"
cmake --build "$B" --target rmvm.test --parallel 2
run_probe(){
  local p="$1"
  python3 "$EVID/fsdiff.py" "$W/$p/corpus" "$W/$p/fs.json" before
  if ! (cd "$W/$p/corpus"; PC3_OUT="$W/$p" "$BIN" '--test-case=PC3 native oracle A') >"$W/$p/raw.log" 2>&1; then
    echo "PC3 $p native run FAILED (raw diagnostic withheld)";exit 1
  fi
  python3 "$EVID/fsdiff.py" "$W/$p/corpus" "$W/$p/fs.json" after
  echo "PC3 $p native execution complete"
}
run_probe baseline
python3 "$EVID/instrument.py" "$L" "$EVID"
cmake --build "$B" --target rmvm.test --parallel 2
run_probe probe
python3 "$EVID/report.py" "$W"
