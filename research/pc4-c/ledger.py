"""Native lexical source/support accounting; no corpus content is emitted."""
import json
from pathlib import Path
import sys
import hashlib

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pc4-b2a"))
from migrate import read_value, encoded, source_part

root = Path(__file__).resolve().parents[1]
a = json.loads((root / "pc4-b2a/manifest.json").read_text())
b = json.loads((root / "pc4-b2b/manifest.json").read_text())
old, new = map(Path, sys.argv[1:3])
models = ["CalculateMeanValues", "CalculateTotalValues", "PrepareFullReport",
          "MeanValue", "MeanNumber", "WhereValueNotEq0", "WhereValueNotEq-200",
          "CalcStatistic", "SaveFullReport2", "SaveShortReport2"]
support = ["FullReportColumnsArray", "FullReportColumnsName", "FileNameSplitter",
           "FileName", "zero", "fzero", "csv_splitter", "folder_splitter",
           "empty_splitter", "eq_entity_name", "config"]
entries = ["performance.json", "absolute_addressing.json",
           "relative_addressing.json", "where_test.json"]
def pinned(path, sha):
    raw = path.read_bytes()
    assert hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest() == sha
    return read_value(raw)

rows = {}
for f in a["files"]:
    name = f["file"]
    x, y = pinned(old / name, f["blob"]), read_value((new / name).read_bytes())
    rows[name] = [len(encoded(source_part(v, name))) for v in (x,y)]
    assert rows[name] == [f["oldBytes"], f["newBytes"]]
    if name == "#.json":
        assert set(x) == set(y) == set(models + support + ["MeasProcessed"])
        def part(v, names):
            return {k: item for k, item in v.items() if k in names}
        code = [len(encoded(part(v, models))) for v in (x,y)]
        aux = [len(encoded(part(v, support))) for v in (x,y)]
        assert encoded(part(x,support)) == encoded(part(y,support))
        assert encoded(x["MeasProcessed"]) == encoded(y["MeasProcessed"])
        data = len(encoded(x["MeasProcessed"]))
        assert code == [14114,12650] and aux == [1229,1229] and data == 4077928
for name, sha, count in b["originals"]:
    n = len(encoded(pinned(old / name,sha)))
    assert n == count and name not in rows
    rows[name] = [n,n]
assert len(rows) == 15
assert set(rows) == {p.name for p in old.glob("*.json")}
def total(names):
    return [sum(rows[n][i] for n in names) for i in range(2)]
entry = total(entries)
admitted = [code[i]+entry[i] for i in range(2)]
nonrose = [n for n,_,_ in b["originals"] if ".rose." not in n]
residual = total(nonrose)
all_sources = total(rows)
assert entry == [3404,3108] and admitted == [17518,15758]
assert residual == [1308,1308] and all_sources == [20307,18547]
roles = {k:sum(s[1]==k for f in a["files"] for s in f["sites"]) for k in ("$obj","$rel","$sub")}
assert list(roles.values()) == [203,7,83]
assert sum(len(f["edits"]) for f in a["files"]) == 1
print("PC4-C LEDGER",json.dumps({"files":rows,"modelRoots":code,"supportRoots":aux,
      "entries":entry,"admitted":admitted,"nonRoseResidual":residual,
      "allSourceSupport":all_sources,"measurementBytes":data,"roles":roles},separators=(",",":")))
