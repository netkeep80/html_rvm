#!/usr/bin/env python3
"""Patch only a temporary exact legacy worktree; fail on ambiguous anchors."""
from pathlib import Path
import sys
root, evidence = map(Path, sys.argv[1:])
def replace(s,a,b):
    if s.count(a)!=1: raise RuntimeError("anchor count !=1: "+repr(a[:90]))
    return s.replace(a,b,1)
vm=root/"modules/common/include/vm.rm.h"
s=vm.read_text(encoding="utf-8")
s=replace(s,"#include <mutex>","#include <mutex>\n#include <fstream>\n#define PC3_TRACE 1")
s=replace(s,"\tusing binary_view = void (*)(vm &rmvm, vm_ctx &$);",(evidence/"hooks.inc").read_text()+"\n\tusing binary_view = void (*)(vm &rmvm, vm_ctx &$);")
s=replace(s,"\t\t\treturn *jptr;","\t\t\tpc3_probe::resolved(str,val_type::is_lval);\n\t\t\treturn *jptr;")
s=replace(s,"\t\t\t\t\t(*it->second)(*this, $);","\t\t\t\t\tpc3_probe::dispatch(ent,$);\n\t\t\t\t\t(*it->second)(*this, $);")
anchor="exec_ent($, string_ref_to<rval>($, ent.get_ref<string const &>()));"
s=replace(s,anchor,"const std::string pc3_name=ent.get_ref<string const &>();\n\t\t\t\t\t\tpc3_probe::exec_string(ent,static_cast<json&>(*this));\n\t\t\t\t\t\t"+anchor+"\n\t\t\t\t\t\tpc3_probe::stage(pc3_name,static_cast<json&>(*this),$);")
vm.write_text(s,encoding="utf-8")
b=root/"modules/console/include/base.rm.h"
s=b.read_text(encoding="utf-8")
a="void  jsonForEachObject(vm& rmvm, vm_ctx& $)\n\t{"
s=replace(s,a,a+"\n\t\tpc3_probe::foreach_site(static_cast<json&>(rmvm),$);")
b.write_text(s,encoding="utf-8")
print("PC3 exact anchor instrumentation applied (5 replacements across two headers)")
