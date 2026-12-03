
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
