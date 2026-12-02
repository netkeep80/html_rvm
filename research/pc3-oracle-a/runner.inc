
// Separate PC3 probe; appended to temporary legacy test source.
#include <cstdlib>
class pc3_db : public file_database_t {
 std::mutex mu;
 void event(const std::string& kind,const std::string& name,const std::string& status){
  std::lock_guard<std::mutex> g(mu);events.push_back(json::array({kind,name,status}));
 }
public:
 json events=json::array();
 pc3_db():file_database_t("./"){}
 void get_entity(json& ent,const string& name)override{
  event("get",name,"attempt");try{file_database_t::get_entity(ent,name);event("get",name,"ok");}
  catch(...){event("get",name,"error");throw;}
 }
 void add_entity(const json& ent,string& name)override{
  event("add","","attempt");try{file_database_t::add_entity(ent,name);event("add",name,"ok");}
  catch(...){event("add",name,"error");throw;}
 }
 void query_entity(json& ent,const json& q)override{
  event("query","","attempt");try{file_database_t::query_entity(ent,q);event("query","","ok");}
  catch(...){event("query","","error");throw;}
 }
};
TEST_CASE("PC3 native oracle A"){
 const char* out=std::getenv("PC3_OUT");REQUIRE(out!=nullptr);
 pc3_db db;vm root(&db);import_relations_model_to(root);
 json res,perf="performance";
#ifdef PC3_TRACE
 pc3_probe::start(static_cast<json&>(root),out);
#endif
 root.exec_ent(res,perf);
#ifdef PC3_TRACE
 pc3_probe::finish();
#endif
 REQUIRE(res.at("meas_count")==230);
 REQUIRE(res.at("report").is_array());
 REQUIRE(res.at("report").size()==7);
 const auto& h=static_cast<json&>(root).at("#");
 json produced=json::object();
 for(auto k:{"MeasValues","TotalValues","FullReport","ShortReport"})produced[k]=h.at(k);
 json record={{"result",res},{"produced",produced},{"db",db.events}};
 std::ofstream f(std::string(out)+"/result.json");f<<record.dump();REQUIRE(f.good());
}
