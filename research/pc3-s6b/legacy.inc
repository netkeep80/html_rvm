#include <cstdlib>
#include <sstream>
TEST_CASE("PC3 S6b1 pinned exception and print witnesses"){
 const char* path=std::getenv("PC3_S6B_FIXTURES");REQUIRE(path!=nullptr);
 std::ifstream in(path);REQUIRE(in.good());json cases;in>>cases;
 const char* evpath=std::getenv("PC3_S6B_DIFFERENCES");REQUIRE(evpath!=nullptr);
 std::ifstream evin(evpath);REQUIRE(evin.good());json evidence;evin>>evidence;
 const auto& d02=evidence.at("D02");int classified=0;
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
  if(d02.contains(id)){
   REQUIRE(mode=="OK");
   const auto& d=d02.at(id);
   CHECK(result!=f.at("result")); // preserve raw difference
   CHECK(result==d.at("oldResult")); // exact whole old wrapper, no generic normalization
   if(f.contains("tag")){
    REQUIRE(d.contains("floatPointer"));
    CHECK(result.at(json::json_pointer(d.at("floatPointer").get<std::string>())).is_number_float());
   }
   std::cout<<"S6b1 D02 "<<id<<" raw_different="<<(result!=f.at("result"))<<" old_exact="<<(result==d.at("oldResult"))<<std::endl;
   ++classified;
  }else if(mode=="OK"){CHECK(result==f.at("result"));if(f.contains("tag"))CHECK(result.is_number_float());}
  else if(mode=="OBSERVE"){
   REQUIRE(id=="E10");CHECK_FALSE(threw);CHECK(result==evidence.at("D03").at(id).at("oldResult"));
   std::cout<<"S6b1 D03 "<<id<<" kernel_caught="<<(!threw)<<" handler_exact="<<(result==evidence.at("D03").at(id).at("oldResult"))<<std::endl;
  }
  if(f.contains("prints")||f.contains("attemptedPrints")){
   const auto& values=f.contains("prints")?f.at("prints"):f.at("attemptedPrints");
   std::string expected;for(const auto& x:values)expected+=x.dump(1)+"\n";
   CHECK(output.str()==expected);
  }
  std::cout<<"S6b1 OLD "<<id<<" "<<(threw?"THROW":"OK")<<" stdout_bytes="<<output.str().size()<<std::endl;++count;
 }
 REQUIRE(count==16);REQUIRE(classified==8);REQUIRE(d02.size()==8);
}
TEST_CASE("PC3 S6b1 unchanged historical exception files"){
 const char* path=std::getenv("PC3_S6B_CORPUS");REQUIRE(path!=nullptr);
 const char* evpath=std::getenv("PC3_S6B_DIFFERENCES");REQUIRE(evpath!=nullptr);
 std::ifstream evin(evpath);REQUIRE(evin.good());json evidence;evin>>evidence;
 int count=0;
 for(const auto& name:{"catch.test.json","throw.test.json","throw.rose.test.json"}){
  std::ifstream in(std::string(path)+"/"+name);REQUIRE(in.good());json source;in>>source;
  test_database_t db("./");vm root(&db);import_relations_model_to(root);json result;vm_ctx ctx(result,source);
  bool threw=false;std::ostringstream output;auto* prev=std::cout.rdbuf(output.rdbuf());
  try{root.exec_ent(ctx,source);}catch(...){threw=true;}
  std::cout.rdbuf(prev);
  const auto& expected=evidence.at("originals").at(name);
  CHECK(threw==expected.at("threw").get<bool>());CHECK(result==expected.at("result"));CHECK(output.str()==expected.at("stdout").get<std::string>());
  std::cout<<"S6b1 ORIGINAL "<<name<<" "<<(threw?"THROW":"OK")<<" R="<<result.dump()<<" stdout="<<json(output.str()).dump()<<std::endl;++count;
 }
 REQUIRE(count==3);
}
