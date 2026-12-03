#include <cstdlib>
#include <sstream>
#include <filesystem>
TEST_CASE("PC3 S6b2 pinned text witnesses"){
 const char* path=std::getenv("PC3_S6B2_FIXTURES");REQUIRE(path!=nullptr);
 std::ifstream in(path);REQUIRE(in.good());json fixtures;in>>fixtures;
 int count=0;
 for(const auto& f:fixtures.at("text")){
  const auto mode=f.at("old").get<std::string>();if(mode=="NOT_RUN")continue;
  const auto id=f.at("id").get<std::string>();CAPTURE(id);
  test_database_t db("./");vm root(&db);import_relations_model_to(root);
  json source=f.contains("rawSource")?json::parse(f.at("rawSource").get<std::string>()):f.at("source"),result;
  vm_ctx ctx(result,source);bool threw=false;std::ostringstream output;auto* prev=std::cout.rdbuf(output.rdbuf());
  try{root.exec_ent(ctx,source);}catch(...){threw=true;}
  std::cout.rdbuf(prev);
  CHECK(threw==(mode=="THROW"));
  if(mode=="OK")CHECK(result==f.at("result"));
  if(f.contains("prints")){std::string expected;for(const auto& x:f.at("prints"))expected+=x.dump(1)+"\n";CHECK(output.str()==expected);}
  std::cout<<"S6b2 OLD "<<id<<" "<<(threw?"THROW":"OK")<<" exact="<<(mode=="OK"&&result==f.at("result"))<<" stdout_bytes="<<output.str().size()<<std::endl;++count;
 }
 REQUIRE(count==17);
}
TEST_CASE("PC3 S6b2 original XML and file DB observations"){
 namespace fs=std::filesystem;
 const char* corpus=std::getenv("PC3_S6B2_CORPUS");REQUIRE(corpus!=nullptr);
 const char* temp=std::getenv("PC3_S6B2_TEMP");REQUIRE(temp!=nullptr);
 for(const auto& name:{"ToXML.test.json","file_database_test.json"}){
  auto dir=fs::path(temp)/name;fs::create_directories(dir);
  fs::copy_file(fs::path(corpus)/"version.json",dir/"version.json");
  file_database_t db(dir.string()+"/");vm root(&db);import_relations_model_to(root);
  std::ifstream in(fs::path(corpus)/name);REQUIRE(in.good());json source,result;in>>source;
  const auto pre=source;
  vm_ctx ctx(result,source);bool threw=false;std::ostringstream output;auto* prev=std::cout.rdbuf(output.rdbuf());
  try{root.exec_ent(ctx,source);}catch(...){threw=true;}
  std::cout.rdbuf(prev);
  size_t added=0;for(auto& f:fs::directory_iterator(dir))if(f.path().filename()!="version.json")++added;
  std::cout<<"S6b2 ORIGINAL "<<name<<" "<<(threw?"THROW":"OK")<<" R_type="<<result.type_name()<<" result_bytes="<<result.dump().size()<<" source_unchanged="<<(source==pre)<<" added_files="<<added<<" stdout_bytes="<<output.str().size()<<std::endl;
 }
}
TEST_CASE("PC3 S6b2 actual isolated file_database_t effects"){
 namespace fs=std::filesystem;
 const char* temp=std::getenv("PC3_S6B2_TEMP");REQUIRE(temp!=nullptr);
 auto dir=fs::path(temp)/"file-witness";REQUIRE(fs::create_directory(dir));
 file_database_t db(dir.string()+"/");vm root(&db);import_relations_model_to(root);
 json a={{"$obj",{{"x",1}}},{"$rel","add_entity"}},b={{"$obj",{{"x",2}}},{"$rel","add_entity"}},ra,rb;
 vm_ctx ca(ra,a),cb(rb,b);root.exec_ent(ca,a);root.exec_ent(cb,b);
 REQUIRE(ra.is_string());REQUIRE(rb.is_string());CHECK(ra!=rb);
 auto check=[&](const json& id,const json& value){
   const auto name=id.get<std::string>();REQUIRE(!name.empty());REQUIRE(name.find_first_not_of("0123456789")==std::string::npos);
   REQUIRE(fs::is_regular_file(dir/(name+".json")));json fromfile;std::ifstream in(dir/(name+".json"));in>>fromfile;CHECK(fromfile==value);
   json loaded;db.get_entity(loaded,name);CHECK(loaded==value);
 };
 check(ra,a.at("$obj"));check(rb,b.at("$obj"));
 json bad=json::array({json{{"$obj",{{"x",3}}},{"$rel","add_entity"}},"missing-controller"}),rc;
 vm_ctx cc(rc,bad);bool threw=false;try{root.exec_ent(cc,bad);}catch(...){threw=true;}
 CHECK(threw);REQUIRE(rc.is_string());check(rc,bad.at(0).at("$obj"));
 CHECK(std::distance(fs::directory_iterator(dir),fs::directory_iterator{})==3);
 std::cout<<"S6b2 FILE_DB two_live_distinct=1 reload_exact=1 late_failure_file_survives=1"<<std::endl;
}
