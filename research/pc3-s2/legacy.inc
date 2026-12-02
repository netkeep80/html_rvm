
#include <cstdlib>
TEST_CASE("PC3 S2 frozen local witnesses"){
  const char* path=std::getenv("PC3_S2_FIXTURES");REQUIRE(path!=nullptr);
  std::ifstream input(path);REQUIRE(input.good());
  json fixtures;input>>fixtures;
  int count=0;
  for(const auto& f:fixtures){
    std::string mode=f.at("old").get<std::string>();
    if(mode!="OK"&&mode!="THROW")continue;
    std::string id=f.at("id").get<std::string>();CAPTURE(id);
    test_database_t db("./");vm root(&db);import_relations_model_to(root);
    json source=f.at("source"),pre=source,result;
    vm_ctx ctx(result,source);
    bool threw=false;
    try{root.exec_ent(ctx,source);}catch(...){threw=true;}
    CHECK(threw==(mode=="THROW"));
    if(mode=="OK"){CHECK(source==pre);CHECK(result==f.at("R"));}
    std::cout<<"PC3-S2 OLD "<<id<<" "<<(threw?"THROW":"OK")
      <<" R_type="<<result.type_name()<<" R="<<result.dump()<<" source="<<source.dump()<<std::endl;
    ++count;
  }
  REQUIRE(count==14);
  std::cout<<"PC3-S2 OLD 14 cases observed"<<std::endl;
}
