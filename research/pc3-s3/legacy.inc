
#include <cstdlib>
#include <cmath>
static std::string pc3_s3_tag(const json& v){
  switch(v.type()){
    case json::value_t::number_integer:return "signed";
    case json::value_t::number_unsigned:return "unsigned";
    case json::value_t::number_float:return v.get<double>()==0.0&&std::signbit(v.get<double>())?"float:-0":"float";
    default:return "";
  }
}
TEST_CASE("PC3 S3 frozen local witnesses"){
  const char* path=std::getenv("PC3_S3_FIXTURES");REQUIRE(path!=nullptr);
  std::ifstream input(path);REQUIRE(input.good());
  json fixtures;input>>fixtures;
  int count=0;
  for(const auto& f:fixtures){
    std::string mode=f.at("old").get<std::string>();
    if(mode!="OK"&&mode!="THROW")continue;
    std::string id=f.at("id").get<std::string>();CAPTURE(id);
    test_database_t db("./");vm root(&db);import_relations_model_to(root);
    json source=json::parse(f.at("source").get<std::string>()),pre=source,result;
    vm_ctx ctx(result,source);
    bool threw=false;
    try{root.exec_ent(ctx,source);}catch(...){threw=true;}
    CHECK(threw==(mode=="THROW"));
    if(mode=="OK"){
      if(f.count("Safter"))pre["S"]=f.at("Safter");
      CHECK(source==pre);CHECK(result==f.at("R"));
      if(f.count("Rtag"))CHECK(pc3_s3_tag(result)==f.at("Rtag").get<std::string>());
      if(f.count("Stag"))CHECK(pc3_s3_tag(source.at("S"))==f.at("Stag").get<std::string>());
      if(f.count("Rtags")){
        json tags=json::array();for(const auto& item:result)tags.push_back(pc3_s3_tag(item));
        CHECK(tags==f.at("Rtags"));
      }
      if(f.count("Stags")){
        json tags=json::array();for(const auto& item:source.at("S"))tags.push_back(pc3_s3_tag(item));
        CHECK(tags==f.at("Stags"));
      }
    }
    std::cout<<"PC3-S3 OLD "<<id<<" "<<(threw?"THROW":"OK")
      <<" R_type="<<result.type_name()<<" R_tag="<<pc3_s3_tag(result)<<" R="<<result.dump()<<" source="<<source.dump()<<std::endl;
    ++count;
  }
  REQUIRE(count==44);
  std::cout<<"PC3-S3 OLD 44 cases observed"<<std::endl;
}
