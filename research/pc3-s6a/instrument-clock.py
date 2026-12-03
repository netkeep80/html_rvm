from pathlib import Path
import sys
p=Path(sys.argv[1])/"modules/console/include/base.rm.h"
s=p.read_text(encoding="utf-8")
a="$.rel = chrono::duration_cast<duration_t>(chrono::steady_clock::now().time_since_epoch()).count();"
assert s.count(a)==1
s=s.replace(a,a+"""
            if (std::is_same<duration_t,chrono::microseconds>::value && pc3_probe::enabled) {
                std::lock_guard<std::mutex> g(pc3_probe::lock);
                std::ofstream f(pc3_probe::out+"/clock.jsonl",std::ios::app);
                f << $.rel.dump() << std::endl;
                if(!f)throw std::runtime_error("PC3 clock evidence write");
            }""")
p.write_text("#include <type_traits>\n"+s,encoding="utf-8")
