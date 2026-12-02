// Temporary observational hooks; inserted only in a copy of pinned legacy headers.
namespace pc3_probe {
inline bool enabled=false;
inline std::mutex lock;
inline std::map<const json*,std::string> names;
inline std::map<std::string,size_t> reads,writes,primitives,aliases,sites;
inline std::vector<std::string> stages;
inline std::string out;
inline void index(const json& x,const std::string& path){
 names[&x]=path;
 if(x.is_object()) for(auto it=x.begin();it!=x.end();++it) index(it.value(),path.empty()?it.key():path+"/"+it.key());
}
inline void start(const json& root,const std::string& folder){out=folder;index(root,"");enabled=true;}
inline void resolved(const std::string& s,bool lval){
 if(!enabled)return; std::lock_guard<std::mutex> g(lock); ++(lval?writes:reads)[s];
}
inline void dispatch(const json& ent,const vm_ctx& c){
 if(!enabled)return; std::lock_guard<std::mutex> g(lock);
 auto i=names.find(&ent); std::string n=i==names.end()?"<unregistered>":i->second;
 ++primitives[n];
 const json* roles[]={&c.ent,&c.obj,&c.rel,&c.sub};
 std::string mask;
 for(int a=0;a<4;++a)for(int b=a+1;b<4;++b)mask+=roles[a]==roles[b]?'1':'0';
 ++aliases[n+":"+mask];
}
inline bool is_stage(const std::string& s){
 return s=="#/CalculateMeanValues"||s=="#/CalculateTotalValues"||s=="#/PrepareFullReport"||s=="#/SaveFullReport2"||s=="#/SaveShortReport2";
}
inline const json* prepare(const json& root){
 auto h=root.find("#");if(h==root.end()||!h->is_object())return nullptr;
 auto p=h->find("PrepareFullReport");return p==h->end()?nullptr:&*p;
}
inline void exec_string(const json& ent,const json& root){
 if(!enabled)return;
 const auto* p=prepare(root);if(!p)return;
 const auto& inner=p->at(5).at("$sub").at(2).at("$sub");
 if(&ent==&inner.at("$sub").at(1)){
  std::lock_guard<std::mutex> g(lock);++sites["generated_exec"];
 }
}
inline void foreach_site(const json& root,const vm_ctx& c){
 if(!enabled)return;
 const auto* p=prepare(root);if(!p)return;
 const auto& outer=p->at(5);
 const auto& inner=outer.at("$sub").at(2).at("$sub");
 const char* site=&c.ent==&outer?"outer":&c.ent==&inner?"inner":nullptr;
 if(!site)return;
 std::lock_guard<std::mutex> g(lock);
 ++sites[std::string(site)+"_calls"];
 sites[std::string(site)+"_items"]+=c.obj.is_array()?c.obj.size():0;
}
inline void stage(const std::string& name,const json& root,const vm_ctx& c){
 if(!enabled||!is_stage(name))return;
 std::lock_guard<std::mutex> g(lock);stages.push_back(name);
 json snap={{"stage",name},{"R",c.rel},{"produced",json::object()}};
 const auto& h=root.at("#");
 for(auto k:{"MeasValues","TotalValues","FullReport","ShortReport"})if(h.contains(k))snap["produced"][k]=h.at(k);
 std::ofstream f(out+"/stage-"+std::to_string(stages.size())+".json");f<<snap.dump();
 if(!f)throw std::runtime_error("PC3 stage evidence write");
}
inline void finish(){
 enabled=false;std::ofstream f(out+"/trace.json");
 f<<json({{"reads",reads},{"writes",writes},{"primitives",primitives},{"aliases",aliases},{"sites",sites},{"stages",stages}}).dump();
 if(!f)throw std::runtime_error("PC3 trace evidence write");
}
}
