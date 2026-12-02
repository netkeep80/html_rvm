#!/usr/bin/env python3
from pathlib import Path
import hashlib,json,sys
root,out=map(Path,sys.argv[1:3])
def snapshot():
    return {str(p.relative_to(root)):hashlib.sha256(p.read_bytes()).hexdigest() for p in root.rglob("*") if p.is_file()}
now=snapshot()
if sys.argv[3]=="before":out.write_text(json.dumps(now,sort_keys=True))
else:
    old=json.loads(out.read_text());out.with_name("fs-delta.json").write_text(json.dumps({k:[old.get(k),now.get(k)] for k in sorted(old.keys()|now.keys()) if old.get(k)!=now.get(k)},sort_keys=True))
