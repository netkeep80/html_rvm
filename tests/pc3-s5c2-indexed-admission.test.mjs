import test from "node:test";
import assert from "node:assert/strict";
import {createPC3S3Session,executePC3S4,snapshotPC2A1Session} from "../research/pc2/a1-contextual-json.mjs";
import {executeMOAtomically,Key} from "../src/mo-core.js";
import {projectPlainJSON} from "../src/mo-json.js";
const ref=$ref=>({$ref});
function compare(s){
 const before=snapshotPC2A1Session(s);
 const expected=executePC3S4(s,{entry:"EXEC",backend:"reference"});
 const actual=executePC3S4(s,{entry:"EXEC",backend:"indexed"});
 const {backendAccounting,...observed}=actual;
 assert.deepEqual(observed,expected);
 assert.equal(snapshotPC2A1Session(s),before);
 assert.equal(snapshotPC2A1Session(actual.session),snapshotPC2A1Session(expected.session));
 if(actual.diagnostic!==null){assert.strictEqual(actual.session,s);assert.deepEqual(actual.committedTrace,[]);}
 assert.equal(backendAccounting.beforeCommit.openSavepoints,0);
 assert.equal(backendAccounting.beforeCommit.mo.openSavepoints,0);
 return actual;
}
const comparison={$obj:ref("$obj"),$rel:"!=",$sub:ref("#/constant")};
const fixture=(size,body=comparison)=>createPC3S3Session({"#/out":{$obj:[1,2],$rel:"foreachobj",$sub:body}},{registry:{"#":{constant:0,unrelated:Array.from({length:size},(_,i)=>({v:i}))}}});
test("S5C2 C04 indexed admission inside capability, exact at two unrelated corpus sizes",()=>{
 for(const size of [32,1024]){
  const r=compare(fixture(size));
  assert.equal(r.diagnostic,null);
  const m=r.session.state.mo,root=m.relations.get(r.session.namespace.get("#")).target;
  const out=projectPlainJSON(m,root);
  assert.deepEqual(out.out,[true,true]);assert.equal(out.unrelated.length,size);
  const a=r.backendAccounting.beforeCommit.mo.jsonAdmission;
  // Initial #/out and two actual #/constant coordinate admissions.
  assert.ok(a.checks>=3);assert.ok(a.hits+a.misses===a.checks);
  console.log("S5C2 C04 admission",JSON.stringify({size,checks:a.checks,hits:a.hits,misses:a.misses,certificates:a.certificates}));
 }
});
test("S5C2 C05 selected forbidden output and foreign write remain exact",()=>{
 for(const [body,d] of [[{$obj:ref("#/out"),$rel:"="},"ITERATOR_UNPROVEN_EFFECT"],[{$obj:ref("$obj"),$rel:"=",$sub:ref("#/constant")},"ITERATOR_FOREIGN_WRITE"]]){
  const r=compare(fixture(32,body));assert.equal(r.diagnostic,d);
 }
});
test("S5C2 C06 malformed off-path registry retains fallback diagnostic in item",()=>{
 const source={$rel:[{"$rel/warm":{$obj:ref("#/constant"),$rel:"="}},{"$rel/out":{$obj:[1,2],$rel:"foreachobj",$sub:comparison}}]};
 const first=compare(createPC3S3Session(source,{registry:{"#":{constant:0}}}));
 assert.equal(first.diagnostic,null);
 const s=first.session,root=s.state.mo.relations.get(s.namespace.get("#")).target;
 const broken=executeMOAtomically(s.state.mo,[{op:"createRelation",id:"r5:unbound",owner:root,label:Key("bad"),target:null}]);
 assert.equal(broken.outcome.status,"OK");
 const r=compare({...s,state:{...s.state,mo:broken.state}});
 assert.equal(r.diagnostic,"JSON_UNBOUND_MEMBER");
 assert.ok(r.attemptedTrace.some(e=>e.op==="iterator-item"));
 assert.ok(r.backendAccounting.beforeCommit.mo.jsonAdmission.misses>0);
});
