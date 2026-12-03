#include <cstdlib>
#include <sstream>
TEST_CASE("PC4 B2b raw ROSE and version observations"){
 const char* dir=std::getenv("PC3_S6B_CORPUS");REQUIRE(dir!=nullptr);
 for(const auto& name:{"version.json","version.rose.json","where_test.rose.json","throw.rose.test.json"}){
  std::ifstream in(std::string(dir)+"/"+name);REQUIRE(in.good());json source,result;in>>source;
  test_database_t db("./");vm root(&db);import_relations_model_to(root);
  const auto pre=source;
  vm_ctx ctx(result,source);bool threw=false;std::ostringstream output;auto* prev=std::cout.rdbuf(output.rdbuf());
  try{root.exec_ent(ctx,source);}catch(...){threw=true;}
  std::cout.rdbuf(prev);
  if(std::string(name)=="version.json"){
   CHECK_FALSE(threw);REQUIRE(result.is_object());CHECK(result.at("rmvm_version")=="3.0.0");
  }
  std::cout<<"PC4-B2b OLD_RAW "<<name<<" "<<(threw?"THROW":"OK")<<" R_type="<<result.type_name()<<" result_bytes="<<result.dump().size()<<" source_unchanged="<<(source==pre)<<" stdout_bytes="<<output.str().size()<<std::endl;
 }
}
