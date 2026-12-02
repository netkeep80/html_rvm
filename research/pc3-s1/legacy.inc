
#include <cstdlib>
TEST_CASE("PC3 S1 frozen local witnesses"){
  const char* path=std::getenv("PC3_S1_FIXTURES");REQUIRE(path!=nullptr);
  std::ifstream input(path);REQUIRE(input.good());
  json fixtures;input>>fixtures;
  int count=0;
  for(const auto& f:fixtures){
    std::string mode=f.at("old").get<std::string>();
    if(mode!="OK"&&mode!="THROW")continue;
    std::string id=f.at("id").get<std::string>();CAPTURE(id);
    test_database_t db("./");vm root(&db);import_relations_model_to(root);
    json source=f.at("source"),result;
    json pre=source.at("S");
    vm_ctx ctx(result,source);
    bool threw=false;
    try{root.exec_ent(ctx,source);}catch(...){threw=true;}
    CHECK(threw==(mode=="THROW"));
    CHECK(source.at("S")==f.at("after"));CHECK(result==f.at("R"));
    std::cout<<"PC3-S1 OLD "<<id<<" "<<(threw?"THROW":"OK")
      <<" S_before_type="<<pre.type_name()<<" S_after_type="<<source.at("S").type_name()
      <<" R_type="<<result.type_name()<<" S="<<source.at("S").dump()<<" R="<<result.dump()<<std::endl;
    ++count;
  }
  for(int i=0;i<2;++i){
    test_database_t db("./");vm root(&db);import_relations_model_to(root);
    json E, O=0, R, S=i==0?json(0):json(0.0), pre=S;
    vm_ctx parent(R,E), ctx(R,O,S,E,parent);
    json controller=i==0?json("=="):json("!=");
    root.exec_ent(ctx,controller);
    CHECK(S==pre);CHECK(S.type()==pre.type());CHECK(R==json(i==0));
    std::cout<<"PC3-S1 OLD C0"<<i+1<<" S="<<S.dump()<<" S_numeric_type="<<int(S.type())<<" R="<<R.dump()<<std::endl;
    ++count;
  }
  REQUIRE(count==24);
  std::cout<<"PC3-S1 OLD 24 cases observed"<<std::endl;
}
