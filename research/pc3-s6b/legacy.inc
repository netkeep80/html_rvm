#include <cstdlib>
#include <sstream>
TEST_CASE("PC3 S6b1 pinned exception and print witnesses"){
 const char* path=std::getenv("PC3_S6B_FIXTURES");REQUIRE(path!=nullptr);
 std::ifstream in(path);REQUIRE(in.good());json cases;in>>cases;
 int count=0;
 for(const auto& f:cases){
  const auto mode=f.at("old").get<std::string>();if(mode=="NOT_RUN")continue;
  const auto id=f.at("id").get<std::string>();CAPTURE(id);
  test_database_t db("./");vm root(&db);import_relations_model_to(root);
  json source=f.contains("rawSource")?json::parse(f.at("rawSource").get<std::string>()):f.at("source"),result;
  vm_ctx ctx(result,source);bool threw=false;std::ostringstream output;auto* prev=std::cout.rdbuf(output.rdbuf());
  try{root.exec_ent(ctx,source);}catch(...){threw=true;}
  std::cout.rdbuf(prev);
  if(mode!="OBSERVE")CHECK(threw==(mode=="THROW"));
  if(mode=="OK"){CHECK(result==f.at("result"));if(f.contains("tag"))CHECK(result.is_number_float());}
  if(f.contains("prints")||f.contains("attemptedPrints")){
   const auto& values=f.contains("prints")?f.at("prints"):f.at("attemptedPrints");
   std::string expected;for(const auto& x:values)expected+=x.dump(1)+"\n";
   CHECK(output.str()==expected);
  }
  std::cout<<"S6b1 OLD "<<id<<" "<<(threw?"THROW":"OK")<<" stdout_bytes="<<output.str().size()<<std::endl;++count;
 }
 REQUIRE(count==16);
}
TEST_CASE("PC3 S6b1 unchanged historical exception files"){
 const char* path=std::getenv("PC3_S6B_CORPUS");REQUIRE(path!=nullptr);
 int count=0;
 for(const auto& name:{"catch.test.json","throw.test.json","throw.rose.test.json"}){
  std::ifstream in(std::string(path)+"/"+name);REQUIRE(in.good());json source;in>>source;
  test_database_t db("./");vm root(&db);import_relations_model_to(root);json result;vm_ctx ctx(result,source);
  bool threw=false;std::ostringstream output;auto* prev=std::cout.rdbuf(output.rdbuf());
  try{root.exec_ent(ctx,source);}catch(...){threw=true;}
  std::cout.rdbuf(prev);std::cout<<"S6b1 ORIGINAL "<<name<<" "<<(threw?"THROW":"OK")<<" R="<<result.dump()<<" stdout="<<json(output.str()).dump()<<std::endl;++count;
 }
 REQUIRE(count==3);
}
