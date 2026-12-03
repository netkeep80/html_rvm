#!/usr/bin/env python3
"""Verify the frozen historical subtree; instrument only a temporary pinned checkout."""
import json,sys
from pathlib import Path
root, fixture_path = map(Path,sys.argv[1:])
corpus=json.loads((root/"modules/console/test/#.json").read_text(encoding="utf-8"))
fixture=json.loads(fixture_path.read_text(encoding="utf-8"))
assert fixture["source"]["$rel"][2]==corpus["PrepareFullReport"][5]
assert fixture["registry"]["#"]=={k:corpus[k] for k in ("FullReportColumnsArray","eq_entity_name")}
assert len(corpus["FullReportColumnsArray"])==28
header=root/"modules/common/include/vm.rm.h"
s=header.read_text(encoding="utf-8")
def replace(a,b):
    global s
    if s.count(a)!=1: raise RuntimeError("nonunique anchor "+repr(a))
    s=s.replace(a,b,1)
replace("\tusing binary_view = void (*)(vm &rmvm, vm_ctx &$);",
        "inline json pc3_s4_generated=json::array();\ninline std::mutex pc3_s4_lock;\n\tusing binary_view = void (*)(vm &rmvm, vm_ctx &$);")
anchor="exec_ent($, string_ref_to<rval>($, ent.get_ref<string const &>()));"
replace(anchor,
        'const bool pc3_capture=ent.get_ref<string const &>()=="$rel/func";\n'
        'json pc3_model; if(pc3_capture) pc3_model=$.rel.at("func");\n'
        +anchor+
        '\nif(pc3_capture){std::lock_guard<std::mutex> g(pc3_s4_lock);'
        'pc3_s4_generated.push_back(json{{"model",pc3_model},{"result",$.rel}});}')
header.write_text(s,encoding="utf-8")
print("PC3-S4 pinned subtree and registry EXACT; two observational instrumentation anchors")
