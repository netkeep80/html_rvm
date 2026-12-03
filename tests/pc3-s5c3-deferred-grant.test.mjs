import test from "node:test";
import assert from "node:assert/strict";
import {createPC3S3Session,executePC3S4,snapshotPC2A1Session} from "../research/pc2/a1-contextual-json.mjs";
import {projectPlainJSON} from "../src/mo-json.js";
const ref=$ref=>({$ref});
const get={$obj:ref("$obj"),$rel:"get",$sub:ref("#/S")};
const iter=(body=get)=>({$obj:[0,1,2],$rel:"foreachobj",$sub:body});
const grant={iteratorAddress:"#/iterate",targetAddress:"#/S"};
const fixture=(extra=[],body=get,other={})=>createPC3S3Session({"$rel/tmp":["#/build","#/iterate",...extra]},{registry:{"#":{build:{"#/S":{$obj:[7],$rel:"="}},iterate:iter(body),other:iter(),...other}}});
function compare(s,g,d){
 const before=snapshotPC2A1Session(s);
 const expected=executePC3S4(s,{entry:"EXEC",backend:"reference",growthGrant:g});
 const actual=executePC3S4(s,{entry:"EXEC",backend:"indexed",growthGrant:g});
 const {backendAccounting,...observed}=actual;
 assert.deepEqual(observed,expected);
 assert.equal(actual.diagnostic,d);
 assert.equal(snapshotPC2A1Session(s),before);
 assert.equal(snapshotPC2A1Session(actual.session),snapshotPC2A1Session(expected.session));
 assert.equal(backendAccounting.beforeCommit.openSavepoints,0);
 assert.equal(backendAccounting.beforeCommit.mo.openSavepoints,0);
 if(d!==null){assert.strictEqual(actual.session,s);assert.deepEqual(actual.committedTrace,[]);}
 return actual;
}
test("S5C3 D01 late-born array exact grant and growth",()=>{
 const s=fixture();assert.equal(s.namespace.has("#"),false);
 const r=compare(s,grant,null);
 assert.deepEqual(r.result,{tmp:[7,null,null]});
 const gs=r.committedTrace.filter(e=>e.op==="get-growth-grant");assert.equal(gs.length,1);
 const g=gs[0],m=r.session.state.mo;
 assert.equal(m.relations.get(g.slot).target.id,g.owner);
 assert.deepEqual(projectPlainJSON(m,{sort:"N",id:g.owner}),[7,null,null]);
 assert.equal(r.committedTrace.filter(e=>e.op==="get-growth-use").length,2);
});
test("S5C3 D02 absent and wrong selector cannot grow",()=>{
 compare(fixture(),undefined,"ITERATOR_FOREIGN_WRITE");
 compare(fixture(),{...grant,iteratorAddress:"#/other"},"ITERATOR_FOREIGN_WRITE");
});
test("S5C3 D03 grant does not allow foreign rebind",()=>{
 const r=compare(fixture([],[get,{$obj:9,$rel:"=",$sub:ref("#/S/0")}]),grant,"ITERATOR_FOREIGN_WRITE");
 assert.ok(r.attemptedTrace.some(e=>e.op==="get-growth-grant"));
});
test("S5C3 D04 invalid descriptor",()=>{
 for(const g of [{...grant,targetAddress:"$rel/S"},{...grant,targetAddress:"other/S"},{...grant,extra:"x"}])
  compare(fixture(),g,"GET_GROWTH_GRANT_INVALID");
});
test("S5C3 D05 nested selector rejected",()=>{
 const s=fixture([],iter(),{});
 compare(s,{...grant,iteratorAddress:"#/iterate/$sub"},"GET_GROWTH_GRANT_SCOPE");
});
test("S5C3 D06 H selector rejected",()=>{
 const s=fixture([],get,{iterate:{"$rel/a":iter(),"$rel/b":0}});
 compare(s,{...grant,iteratorAddress:"#/iterate/$rel~1a"},"GET_GROWTH_GRANT_SCOPE");
});
test("S5C3 D07 late rollback after granted growth",()=>{
 const r=compare(fixture(["missing-controller"]),grant,"GLOBAL_NOT_FOUND");
 assert.equal(r.attemptedTrace.filter(e=>e.op==="get-growth-use").length,2);
});
