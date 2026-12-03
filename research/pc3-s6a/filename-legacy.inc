
#include <cstdlib>
TEST_CASE("PC3 S6a filename H lifetime witness"){
  const char* path=std::getenv("PC3_S6A_CORPUS");REQUIRE(path!=nullptr);
  std::ifstream input(path);REQUIRE(input.good());
  json corpus;input>>corpus;
  const auto& config=corpus.at("config");
  for(const auto& stage:{"SaveFullReport2","SaveShortReport2"}){
    CAPTURE(stage);
    json source;
    int found=0;
    for(const auto& term:corpus.at(stage)){
      if(term.is_object()&&term.contains("$rel/FileInfo/FileName")){
        source=term.at("$rel/FileInfo/FileName");++found;
      }
    }
    REQUIRE(found==1);
    REQUIRE(source.is_array());REQUIRE(source.size()==2);
    REQUIRE(source.at(0).contains("$rel/0"));REQUIRE(source.at(0).contains("$rel/1"));
    const std::string prefix=config.at(std::string(stage)=="SaveFullReport2"?"FullReportNamePrefix":"ShortReportNamePrefix").get<std::string>();
    const std::string postfix=config.at("ReportNamePostfix").get<std::string>();
    const std::string delim=corpus.at("FileNameSplitter").get<std::string>();
    const json expected=prefix+delim+postfix;
    test_database_t db("./");vm root(&db);import_relations_model_to(root);
    static_cast<json&>(root)["#"]={{"config",config},{"FileNameSplitter",delim}};
    // The original filename vector begins with null R; the instrumented
    // old VM must detect a moved coordinate before touching a stale reference.
    json result,model=source;
    vm_ctx ctx(result,model);
    bool stale=false;
    try{root.exec_ent(ctx,model);}
    catch(const json& e){stale=e.dump().find("PC3_H_STALE_PREPARED_REFERENCE")!=std::string::npos;}
    CHECK(stale);
    CHECK(result==json::array({nullptr,nullptr}));
    // Causal control: materialize the complete shape before capturing references.
    // The same old primitive and exact source vector are then executed unchanged.
    json presized=json::array({nullptr,nullptr}),control=source;
    vm_ctx cc(presized,control);
    root.exec_ent(cc,control);
    CHECK(presized==expected);
    CHECK(control==source);
    std::cout<<"S6a FILENAME LIFETIME "<<stage<<" stale_before_dispatch="<<stale<<" presized_exact="<<(presized==expected)<<std::endl;
  }
}
