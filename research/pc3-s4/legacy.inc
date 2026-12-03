
#include <cstdlib>
TEST_CASE("PC3 S4 exact generated EXEC witness"){
  const char* path=std::getenv("PC3_S4_FIXTURE");REQUIRE(path!=nullptr);
  std::ifstream input(path);REQUIRE(input.good());
  json fixture;input>>fixture;
  test_database_t db("./");vm root(&db);import_relations_model_to(root);
  json& root_json=static_cast<json&>(root);
  root_json["#"]=fixture.at("registry").at("#");
  json source=fixture.at("source"),original=source,result;
  pc3_s4_generated=json::array();
  vm_ctx ctx(result,source);
  root.exec_ent(ctx,source);
  CHECK(source==original);
  CHECK(root_json.at("#")==fixture.at("registry").at("#"));
  CHECK(result==fixture.at("expected"));
  REQUIRE(pc3_s4_generated.size()==28);
  CHECK(pc3_s4_generated==fixture.at("generated"));
  std::cout<<"PC3-S4 OLD E01 result="<<result.dump()<<std::endl;
  std::cout<<"PC3-S4 OLD E01 generated="<<pc3_s4_generated.dump()<<std::endl;
  std::cout<<"PC3-S4 OLD E01 observed 28 exact generated models and results"<<std::endl;
}

TEST_CASE("PC3 S4 local cross-checks"){
  const char* path=std::getenv("PC3_S4_FIXTURE");REQUIRE(path!=nullptr);
  std::ifstream input(path);REQUIRE(input.good());
  json fixture;input>>fixture;
  int count=0;
  for(const auto& f:fixture.at("controls")){
    const auto id=f.at("id").get<std::string>();CAPTURE(id);
    test_database_t db("./");vm root(&db);import_relations_model_to(root);
    json source=f.at("source"),expected=source,result;
    if(f.contains("Safter"))expected["S"]=f.at("Safter");
    vm_ctx ctx(result,source);root.exec_ent(ctx,source);
    CHECK(result==f.at("R"));CHECK(source==expected);
    if(f.contains("Rtag"))CHECK(result.type()==json::value_t::number_unsigned);
    std::cout<<"PC3-S4 OLD X "<<id<<" R="<<result.dump()<<" source="<<source.dump()<<std::endl;
    ++count;
  }
  REQUIRE(count==10);
  std::cout<<"PC3-S4 OLD X 10 local cross-checks observed"<<std::endl;
}
