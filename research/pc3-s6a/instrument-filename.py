#!/usr/bin/env python3
"""Private native witness: detect a stale prepared reference BEFORE dereferencing it."""
from pathlib import Path
import sys
p=Path(sys.argv[1])/"modules/common/include/vm.rm.h"
s=p.read_text(encoding="utf-8")
def patch(a,b):
    global s
    if s.count(a)!=1: raise RuntimeError("exact anchor required: "+repr(a))
    s=s.replace(a,b,1)
patch("#include <mutex>","#include <mutex>\n#include <cstdint>")
patch("vct.reserve(ent.size());","""vct.reserve(ent.size());
                        const bool pc3_filename_pair=ent.size()==2 && ent.contains("$rel/0") && ent.contains("$rel/1");
                        std::uintptr_t pc3_first=0;""")
patch("vct.emplace_back(\n\t\t\t\t\t\t\t\t\tstring_ref_to<lval>($, it.key()),","""auto& pc3_target=string_ref_to<lval>($,it.key());
                            if(pc3_filename_pair && it.key()=="$rel/0")
                                pc3_first=reinterpret_cast<std::uintptr_t>(&pc3_target);
                            vct.emplace_back(
                                pc3_target,""")
patch("for_each(std::execution::par, vct.begin(), vct.end(), callctx_thread);","""if(pc3_filename_pair) {
                            const auto current=reinterpret_cast<std::uintptr_t>(&string_ref_to<rval>($,"$rel/0"));
                            if(pc3_first!=current) throw json("PC3_H_STALE_PREPARED_REFERENCE");
                        }
                        for_each(std::execution::par, vct.begin(), vct.end(), callctx_thread);""")
p.write_text(s,encoding="utf-8")
print("S6a filename witness exact anchors applied: stale references refused before use")
