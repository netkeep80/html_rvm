import test from "node:test";
import assert from "node:assert/strict";
import {createPC3S3Session,executePC3S4,snapshotPC2A1Session} from "../research/pc2/a1-contextual-json.mjs";
import {projectPlainJSON} from "../src/mo-json.js";
const ref=$ref=>({$ref});
const source=body=>({"#/out":{$obj:[1,2],$rel:"foreachobj",$sub:body}});
function run(body,backend){
 const s=createPC3S3Session(source(body),{registry:{"#":{constant:0}}});
 const before=snapshotPC2A1Session(s);
 const result=executePC3S4(s,{entry:"EXEC",backend});
 assert.equal(snapshotPC2A1Session(s),before);
 return {s,result};
}
for(const backend of ["reference","indexed"]){
 test("S5C2 C01 unrelated protected subtree is not a semantic read "+backend,()=>{
   const {result}=run({$obj:ref("$obj"),$rel:"!=",$sub:ref("#/constant")},backend);
   assert.equal(result.diagnostic,null);
   const m=result.session.state.mo,root=m.relations.get(result.session.namespace.get("#")).target;
   assert.deepEqual(projectPlainJSON(m,root),{constant:0,out:[true,true]});
 });
 test("S5C2 C02 actual forbidden output read remains rejected "+backend,()=>{
   const {s,result}=run({$obj:ref("#/out"),$rel:"="},backend);
   assert.equal(result.diagnostic,"ITERATOR_UNPROVEN_EFFECT");
   assert.strictEqual(result.session,s);assert.deepEqual(result.committedTrace,[]);
 });
 test("S5C2 C03 actual foreign write remains rejected "+backend,()=>{
   const {s,result}=run({$obj:ref("$obj"),$rel:"=",$sub:ref("#/constant")},backend);
   assert.equal(result.diagnostic,"ITERATOR_FOREIGN_WRITE");
   assert.strictEqual(result.session,s);assert.deepEqual(result.committedTrace,[]);
 });
}
