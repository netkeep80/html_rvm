#!/usr/bin/env python3
import hashlib,json,sys
from pathlib import Path
from collections import Counter
work=Path(sys.argv[1])
def read(p): return json.loads(p.read_text(encoding="utf-8"))
def canon(x): return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False).encode()
def digest(x): return hashlib.sha256(canon(x)).hexdigest()
a=read(work/"baseline/result.json"); b=read(work/"probe/result.json"); t=read(work/"probe/trace.json")
for x in (a,b):
    assert "test_duration" in x["result"]
    del x["result"]["test_duration"]
assert canon(a["result"])==canon(b["result"]),"final result mismatch"
assert canon(a["produced"])==canon(b["produced"]),"produced-state mismatch"
assert Counter(map(tuple,a["db"]))==Counter(map(tuple,b["db"])),"DB event multiset mismatch"
assert read(work/"baseline/fs-delta.json")==read(work/"probe/fs-delta.json"),"filesystem delta mismatch"
stages=["#/CalculateMeanValues","#/CalculateTotalValues","#/PrepareFullReport","#/SaveFullReport2","#/SaveShortReport2"]
assert t["stages"]==stages,"five exact stages required"
for i,name in enumerate(stages,1):
    snap=read(work/f"probe/stage-{i}.json");assert snap["stage"]==name
    print("PC3 stage",i,name,"R sha256",digest(snap["R"]),"produced",sorted(snap["produced"]))
assert t["primitives"] and t["reads"] and t["writes"],"missing trace"
assert sum(t["aliases"].values())==sum(t["primitives"].values()),"alias denominator"
known={"CalculateMeanValues","CalculateTotalValues","PrepareFullReport","SaveFullReport2","SaveShortReport2","CalcStatistic","MeasProcessed","MeasValues","TotalValues","FullReport","ShortReport","FullReportColumnsArray","FullReportColumnsName","MeanValue","MeanNumber","WhereValueNotEq0","WhereValueNotEq-200","FileNameSplitter","FileName","zero","fzero","csv_splitter","folder_splitter","empty_splitter","eq_entity_name","config"}
for channel in ("reads","writes"):
    top=Counter(); other=Counter()
    for path,count in t[channel].items():
        if path.startswith("#/"):
            name=path.split("/")[1];top[name if name in known else "<other>"]+=count
        else:
            prefix=path.split("/")[0];other["context" if prefix.startswith("$") else "external_or_primitive"]+=count
    print("PC3",channel,"root",json.dumps(top,sort_keys=True),"other",json.dumps(other,sort_keys=True))
print("PC3 dispatch",json.dumps(t["primitives"],sort_keys=True))
print("PC3 role masks",json.dumps(t["aliases"],sort_keys=True))
print("PC3 exact historical foreach/EXEC sites",json.dumps({k:t["sites"].get(k,0) for k in ("outer_calls","outer_items","inner_calls","inner_items","generated_exec")},sort_keys=True))
db=Counter((k,n if n in ("#","performance","") else "<other>",s) for k,n,s in b["db"])
print("PC3 db",json.dumps([[*k,v] for k,v in sorted(db.items())]))
print("PC3 filesystem delta count",len(read(work/"probe/fs-delta.json")))
for k,v in b["produced"].items():
    print("PC3 produced",k,"size",len(v),"sha256",digest(v))
print("PC3 final stable sha256",digest(b["result"]))
print("PC3 native oracle A: exact stable result and four produced roots MATCH; 5/5 stages observed; no new-engine parity")
