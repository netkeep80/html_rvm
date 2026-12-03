import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { executeMO, Role, P } from "../src/mo-core.js";
import { projectPlainJSON } from "../src/mo-json.js";
import { createFrame, validateE1State } from "../research/pc1/e1-witness.mjs";
import { createPC3S3Session, executePC3S3, executePC3S4 as executeDefaultS4, snapshotPC2A1Session } from "../research/pc2/a1-contextual-json.mjs";

import { compareIndexedS4, pinnedReference } from "../research/pc3-s5b2b/compare.mjs";

let exactComparisons=0;
const executePC3S4=(session,options)=>{
  if(!pinnedReference)return executeDefaultS4(session,options);
  const result=compareIndexedS4(session,options);
  exactComparisons++;
  return result;
};
test.after(()=>{
  if(pinnedReference){
    assert.equal(exactComparisons,53);
    console.log("S5B2b.2 original S4 exact comparisons",exactComparisons);
  }
});

const ref = address => ({$ref:address});
const copy = address => ({$obj:ref(address),$rel:"="});
const erase = {$obj:"a",$rel:"erase",$sub:ref("$ent/S")};
const fixture = (steps, a=7) => ({S:{a,b:2},$rel:steps});
const lookup = (mo,owner,key) => [...mo.relations].find(([,p])=>p.owner.sort==="N"&&p.owner.id===owner.id&&p.label.kind==="key"&&p.label.value===key);
const slots = session => {
  const mo=session.state.mo;
  const [s,sp]=lookup(mo,session.sourceRoot,"S");
  const [a]=lookup(mo,sp.target,"a");
  return {s,a};
};
const run = session => executePC3S4(session,{entry:"EXEC"});
function rollback(session,execute,diagnostic) {
  const before=snapshotPC2A1Session(session);
  const result=execute(session,{entry:"EXEC"});
  assert.equal(result.diagnostic,diagnostic);
  assert.equal(snapshotPC2A1Session(result.session),before);
  assert.deepEqual(result.committedTrace,[]);
  return result;
}
function liveFrames(session,result) {
  assert.equal(result.diagnostic,null);
  validateE1State(result.session.state);
  const {frames,usedFrames}=result.session.state;
  assert.deepEqual([...frames.keys()].sort(),[...session.state.frames.keys(),result.hostFrame].sort());
  const created=result.committedTrace.filter(e=>e.roles&&e.status==="OK"&&["V","H","VIEW","where-item","foreach-item","a2-host-frame"].includes(e.op));
  const retired=result.committedTrace.filter(e=>e.op==="frame-exit");
  assert.deepEqual(retired.map(e=>e.id).sort(),created.filter(e=>e.id!==result.hostFrame).map(e=>e.id).sort());
  for(const e of retired) {
    assert.ok(usedFrames.has(e.id));
    assert.equal(frames.has(e.id),false);
    assert.deepEqual(e.roles,created.find(c=>c.id===e.id).roles);
    assert.equal(createFrame(result.session.state,{id:e.id,parent:null,...frames.get(result.hostFrame).roles}).outcome.diagnostic,"FRAME_NO_RESURRECTION");
  }
}
function erased(session,result,expected) {
  liveFrames(session,result);
  assert.deepEqual(result.result,expected);
  const {s,a}=slots(session);
  const mo=result.session.state.mo;
  assert.equal(mo.relations.has(a),false);
  assert.ok(mo.used.P.has(a));
  assert.deepEqual(projectPlainJSON(mo,mo.relations.get(s).target),{b:2});
}
test("PC3-S4 F01 completed COPY frame permits erase; S3 unchanged",()=>{
  const session=createPC3S3Session(fixture([copy("$ent/S/a"),erase]));
  rollback(session,executePC3S3,"MISSING_SLOT");
  erased(session,run(session),7);
});
test("PC3-S4 F02 active pre-existing frame protects role",()=>{
  const session=createPC3S3Session(fixture([copy("$ent/S/a"),erase]));
  const {a}=slots(session);
  const created=createFrame(session.state,{id:"witness:active",E:a,O:a,R:a,S:a});
  assert.equal(created.outcome.status,"OK");
  session.state=created.state;
  rollback(session,executePC3S4,"ACTIVE_FRAME_REFERENCE");
});
test("PC3-S4 F03 real incoming relation protects member",()=>{
  const session=createPC3S3Session(fixture([copy("$ent/S/a"),erase]));
  const {a}=slots(session);
  const created=executeMO(session.state.mo,{op:"createRelation",id:"witness:incoming",owner:session.sourceRoot,label:Role("witness"),target:P(a)});
  assert.equal(created.outcome.status,"OK");
  session.state={...session.state,mo:created.state};
  rollback(session,executePC3S4,"RELATION_REFERENCED");
});
test("PC3-S4 F04 completed iterator frames do not pin input",()=>{
  const session=createPC3S3Session(fixture([{$obj:ref("$ent/S/a"),$rel:"foreachobj",$sub:"="},erase],[1,2]));
  erased(session,run(session),[1,2]);
});
test("PC3-S4 F05 late failure rolls back retirement and deletion",()=>{
  const session=createPC3S3Session(fixture([copy("$ent/S/a"),erase,"missing-controller"]));
  const result=rollback(session,executePC3S4,"GLOBAL_NOT_FOUND");
  assert.ok(result.attemptedTrace.some(e=>e.op==="frame-exit"));
  assert.ok(result.attemptedTrace.some(e=>e.op==="pc3-erase"&&e.status==="OK"));
});
for(const [id,exec] of [["F06","$ent/S/func"],["F07",ref("$ent/S/func")]]) test("PC3-S4 "+id+" live generated model",()=>{
  const model={$obj:7,$rel:"="};
  const source={S:{func:null},M:model,$rel:[{$obj:ref("$ent/M"),$rel:"=",$sub:ref("$ent/S/func")},exec]};
  const session=createPC3S3Session(source);
  const result=run(session);
  liveFrames(session,result);
  assert.equal(result.result,7);
  const mo=result.session.state.mo;
  const [,s]=lookup(mo,session.sourceRoot,"S");
  const [,func]=lookup(mo,s.target,"func");
  assert.deepEqual(projectPlainJSON(mo,func.target),model);
  assert.ok(result.committedTrace.some(e=>e.op===(id==="F06"?"exec-address":"exec-ref")));
});

function hSource(branches,extra={}) {return {...extra,$rel:branches};}
function rejectH(source,diagnostic,options={}) {
  const session=createPC3S3Session(source,options);
  const result=rollback(session,executePC3S4,diagnostic);
  assert.ok(!result.attemptedTrace.some(e=>e.op==="H-route"));
}
for(const [id,prefix,expected] of [
  ["HC01","",{a:1,b:2}],
  ["HC02","FileInfo/",{FileInfo:{a:1,b:2}}]
]) test("PC3-S4 "+id+" shared preparation",()=>{
  const session=createPC3S3Session(hSource({["$rel/"+prefix+"a"]:1,["$rel/"+prefix+"b"]:2}));
  rollback(session,executePC3S3,"H_UNPROVEN_INTERFERENCE");
  const result=run(session);
  liveFrames(session,result);
  assert.deepEqual(result.result,expected);
  assert.equal(result.committedTrace.filter(e=>e.op==="H-effect-check").length,2);
});
test("PC3-S4 HC03 aliased destination",()=>{
  rejectH(hSource({"$rel/a":1,"$sub/a":2}),"H_ALIAS_CONFLICT");
});
test("PC3-S4 HC04 prefix overlap",()=>{
  rejectH(hSource({"$rel/a":1,"$rel/a/b":2}),"H_PREFIX_CONFLICT");
});
test("PC3-S4 HC05 cold host preparation",()=>{
  rejectH(hSource({"$rel/a":ref("cold"),"$rel/b":2}),"H_UNPROVEN_INTERFERENCE",{registry:{cold:1}});
});
test("PC3-S4 HC06 nonlocal baseline write",()=>{
  rejectH(hSource({"$rel/a":{$obj:9,$rel:"=",$sub:ref("$ent/S")},"$rel/b":2},{S:7}),"H_UNPROVEN_INTERFERENCE");
});
test("PC3-S4 HC07 sibling read/write",()=>{
  rejectH(hSource({"$rel/a":1,"$rel/b":copy("$$rel/a")}),"H_READ_WRITE_CONFLICT");
});

const indexMember=(mo,owner,index)=>[...mo.relations].find(([,p])=>p.owner.sort==="N"&&p.owner.id===owner.id&&p.label.kind==="index"&&p.label.value===index);
const getForeign={$obj:ref("$obj"),$rel:"get",$sub:ref("$$ent/S")};
const growSource=(items=[0,1,2],body=getForeign,tail=[],extra={})=>({S:[7],...extra,$rel:[{$obj:items,$rel:"foreachobj",$sub:body},...tail]});
function growthFixture(source,nested=false) {
  const session=createPC3S3Session(source);
  const mo=session.state.mo;
  const [slot,s]=lookup(mo,session.sourceRoot,"S");
  const [,rel]=lookup(mo,session.sourceRoot,"$rel");
  const [outer,iterator]=indexMember(mo,rel.target,0);
  const e=nested?lookup(mo,iterator.target,"$sub")[0]:outer;
  return {session,grant:{slot,owner:s.target.id,iterator:e},original:indexMember(mo,s.target,0)};
}
const grow=(session,grant)=>executePC3S4(session,{entry:"EXEC",growthGrant:grant});
function growthRollback(f,diagnostic) {
  return rollback(f.session,(s)=>grow(s,f.grant),diagnostic);
}
for(const [id,items,expected] of [
  ["G01",[0,1,2],[7,null,null]],
  ["G02",[0,1,2,2],[7,null,null,null]]
])test("PC3-S4 "+id+" bounded foreign get",()=>{
  const {session,grant,original}=growthFixture(growSource(items));
  const result=grow(session,grant);
  liveFrames(session,result);
  assert.deepEqual(result.result,expected);
  const mo=result.session.state.mo;
  assert.equal(mo.relations.get(grant.slot).target.id,grant.owner);
  assert.deepEqual(mo.relations.get(original[0]),original[1]);
  assert.deepEqual(projectPlainJSON(mo,{sort:"N",id:grant.owner}),[7,null,null]);
  assert.equal(result.committedTrace.filter(e=>e.op==="get-growth-grant").length,1);
  const growth=result.committedTrace.filter(e=>e.op==="pc3-get-granted-growth");
  assert.equal(growth.flatMap(e=>e.actions).filter(a=>a.op==="createRelation").length,2);
});
test("PC3-S4 G03 no grant",()=>{
  const f=growthFixture(growSource());
  rollback(f.session,executePC3S4,"ITERATOR_FOREIGN_WRITE");
});
test("PC3-S4 G04 shared foreign owner",()=>{
  const f=growthFixture(growSource([0,1,2],getForeign,[],{T:[7]}));
  const [other]=lookup(f.session.state.mo,f.session.sourceRoot,"T");
  const changed=executeMO(f.session.state.mo,{op:"rebindRelation",id:other,target:{sort:"N",id:f.grant.owner}});
  assert.equal(changed.outcome.status,"OK");
  f.session.state={...f.session.state,mo:changed.state};
  growthRollback(f,"PC3_MATERIALIZATION_OVERLAP");
});
test("PC3-S4 G05 grant does not permit foreign rebind",()=>{
  const f=growthFixture(growSource([1],[getForeign,{$obj:9,$rel:"=",$sub:ref("$$ent/S/0")}]));
  const result=growthRollback(f,"ITERATOR_FOREIGN_WRITE");
  assert.ok(result.attemptedTrace.some(e=>e.op==="get-growth-use"));
});
test("PC3-S4 G06 late error rolls back growth",()=>{
  const f=growthFixture(growSource([0,1,2],getForeign,["missing-controller"]));
  const result=growthRollback(f,"GLOBAL_NOT_FOUND");
  assert.ok(result.attemptedTrace.some(e=>e.op==="get-growth-use"));
});
test("PC3-S4 G07 input overlaps grant",()=>{
  const f=growthFixture(growSource(ref("$ent/S")));
  growthRollback(f,"GET_GROWTH_GRANT_OVERLAP");
});
test("PC3-S4 G08 nested grant prohibited",()=>{
  const f=growthFixture(growSource([0],{$obj:[0,1],$rel:"foreachobj",$sub:getForeign}),true);
  growthRollback(f,"GET_GROWTH_GRANT_SCOPE");
});
test("PC3-S4 G09 multi-H grant prohibited",()=>{
  const f=growthFixture(growSource([1],{"$rel/a":getForeign,"$rel/b":0}));
  growthRollback(f,"ITERATOR_FOREIGN_WRITE");
});
test("PC3-S4 G10 bounded materialization",()=>{
  const f=growthFixture(growSource([4096]));
  growthRollback(f,"MATERIALIZATION_LIMIT");
});

function hSuccess(source,expected) {
  const session=createPC3S3Session(source);
  const result=run(session);
  liveFrames(session,result);
  assert.deepEqual(result.result,expected);
  assert.ok(result.committedTrace.some(e=>e.op==="H-effect-check"));
  return result;
}
const initH=(initial,branches,tail=[])=>({$rel:[{$obj:initial,$rel:"="},branches,...tail]});
const forEachModel=(items,body="=")=>({$obj:items,$rel:"foreachobj",$sub:body});
const whereModel=(items,body="is_number")=>({$obj:items,$rel:"where",$sub:body});
test("PC3-S4 HB01 nested H fresh identities",()=>{
  hSuccess(hSource({"$rel/a":{"$rel/x":1,"$rel/y":2},"$rel/b":{"$rel/x":3,"$rel/y":4}}),
    {a:{x:1,y:2},b:{x:3,y:4}});
});
test("PC3-S4 HB02 independent foreach and where",()=>{
  hSuccess(hSource({"$rel/a":forEachModel([1,2]),"$rel/b":whereModel([1,"x",2])}),{a:[1,2],b:[1,2]});
});
test("PC3-S4 HB03 erase local baseline member",()=>{
  const result=hSuccess(initH({a:{x:1,y:2},b:0},{"$rel/a":{$obj:"x",$rel:"erase"},"$rel/b":3}),{a:{y:2},b:3});
  const mo=result.session.state.mo;
  const erased=result.committedTrace.find(e=>e.op==="pc3-erase").action.id;
  const embed=result.committedTrace.find(e=>e.op==="copy-embed"&&e.actions.some(a=>a.label?.value==="y"));
  const y=embed.actions.find(a=>a.label?.value==="y");
  assert.ok(mo.used.P.has(erased));assert.equal(mo.relations.has(erased),false);
  assert.deepEqual(mo.relations.get(y.id).target,y.target);
  assert.ok(result.committedTrace.some(e=>e.op==="H-proof"&&e.branches.some(b=>b.shapeWrites.length)));
});
test("PC3-S4 HB04 union local baseline array",()=>{
  const result=hSuccess(initH({a:[1],b:0},{"$rel/a":{$obj:[2,3],$rel:"union"},"$rel/b":4}),{a:[1,2,3],b:4});
  const initial=result.committedTrace.find(e=>e.op==="copy-embed"&&e.actions.some(a=>a.label?.kind==="index"));
  const p=initial.actions.find(a=>a.label?.kind==="index"&&a.label.value===0);
  assert.deepEqual(result.session.state.mo.relations.get(p.id).target,p.target);
});
test("PC3-S4 HB05 get creates local missing member",()=>{
  hSuccess(initH({a:{data:{},out:null},b:0},{"$rel/a":{"$rel/out":{$obj:"k",$rel:"get",$sub:ref("$$rel/a/data")}},"$rel/b":2}),
    {a:{data:{k:null},out:null},b:2});
});
test("PC3-S4 HB06 whole shape read conflicts with local creation",()=>{
  rejectH(initH({a:{},b:null},{"$rel/a":{"$rel/k":1},"$rel/b":copy("$$rel/a")}),"H_READ_WRITE_CONFLICT");
});
test("PC3-S4 HB07 foreign owner mutation rejected",()=>{
  rejectH(hSource({"$rel/a":{$obj:"k",$rel:"get",$sub:ref("$ent/S")},"$rel/b":2},{S:{}}),"H_UNPROVEN_INTERFERENCE");
});
test("PC3-S4 HB08 ALIAS remains unproven",()=>{
  rejectH(hSource({"$rel/a":{$obj:1,$rel:"ALIAS"},"$rel/b":2}),"H_UNPROVEN_INTERFERENCE");
});
test("PC3-S4 HB09 nested where inside foreach in H",()=>{
  hSuccess(hSource({"$rel/a":forEachModel([[1,"x"],[2,null]],whereModel(ref("$obj"))),"$rel/b":9}),{a:[[1],[2]],b:9});
});
test("PC3-S4 HB10 late failure rolls back local structural effects",()=>{
  const session=createPC3S3Session(initH({a:{x:1,y:2},b:[1]},{"$rel/a":{$obj:"x",$rel:"erase"},"$rel/b":{$obj:[2],$rel:"union"}},["missing-controller"]));
  const result=rollback(session,executePC3S4,"GLOBAL_NOT_FOUND");
  assert.ok(result.attemptedTrace.some(e=>e.op==="pc3-erase"&&e.status==="OK"));
  assert.ok(result.attemptedTrace.some(e=>e.op==="pc3-union"&&e.status==="OK"));
});

const historical=JSON.parse(readFileSync(new URL("../research/pc3-s4/fixture.json",import.meta.url),"utf8"));
test("PC3-S4 E01 exact historical generated EXEC subtree",()=>{
  const session=createPC3S3Session(JSON.stringify(historical.source),{rawSource:true,rawRegistry:{"#":JSON.stringify(historical.registry["#"])}});
  const result=run(session);
  liveFrames(session,result);
  assert.deepEqual(result.result,historical.expected);
  const mo=result.session.state.mo;
  const calls=result.committedTrace.filter(e=>e.op==="exec-address"&&e.address==="$rel/func");
  assert.equal(calls.length,historical.generated.length);
  assert.equal(new Set(calls.map(e=>e.slot)).size,calls.length);
  const actual=calls.map(e=>projectPlainJSON(mo,mo.relations.get(e.slot).target));
  assert.deepEqual(actual,historical.generated.map(e=>e.model));
  assert.deepEqual(result.result.body[0],historical.generated.map(e=>e.result));
  assert.deepEqual(projectPlainJSON(mo,session.sourceRoot),historical.source);
  assert.deepEqual(projectPlainJSON(mo,mo.relations.get(result.session.namespace.get("#")).target),historical.registry["#"]);
});
const installModel={$obj:ref("$ent/M"),$rel:"=",$sub:ref("$ent/S/func")};
test("PC3-S4 E02 modify live controller and execute again",()=>{
  const source={S:{func:null},M:{$obj:7,$rel:"="},$rel:[installModel,"$ent/S/func",
    {$obj:"json/null",$rel:"=",$sub:ref("$ent/S/func/$rel")},ref("$ent/S/func")]};
  const session=createPC3S3Session(source);
  const result=run(session);
  liveFrames(session,result);
  assert.equal(result.result,null);
  const trace=result.committedTrace,mo=result.session.state.mo;
  const first=trace.find(e=>e.op==="exec-address"&&e.address==="$ent/S/func");
  const second=trace.find(e=>e.op==="exec-ref"&&e.address==="$ent/S/func");
  assert.equal(first.slot,second.slot);
  const func=mo.relations.get(first.slot).target;
  const [objId]=lookup(mo,func,"$obj");
  const [controller,rel]=lookup(mo,func,"$rel");
  assert.ok(trace.some(e=>e.op==="copy"&&e.O===objId&&e.S===result.resultSlot.id&&e.status==="OK"));
  const birth=trace.flatMap(e=>e.actions??[]).find(a=>a.op==="createRelation"&&a.id===controller);
  assert.notDeepEqual(birth.target,rel.target);
  assert.ok(trace.some(e=>e.action?.op==="rebindRelation"&&e.action.id===controller));
  assert.deepEqual(projectPlainJSON(mo,func),{$obj:7,$rel:"json/null"});
});
test("PC3-S4 E03 generated exact reference remains distinct from string data",()=>{
  const source={D:42,S:{func:null},M:{$obj:ref("$ent/D"),$rel:"="},$rel:[installModel,"$ent/S/func"]};
  const session=createPC3S3Session(JSON.stringify(source),{rawSource:true});
  const result=run(session);
  liveFrames(session,result);
  assert.equal(result.result,42);
  assert.equal(result.session.numericTags.get(result.session.state.mo.relations.get(result.resultSlot.id).target.id),"unsigned");
  const slot=result.committedTrace.find(e=>e.op==="exec-address"&&e.address==="$ent/S/func").slot;
  assert.deepEqual(projectPlainJSON(result.session.state.mo,result.session.state.mo.relations.get(slot).target),source.M);
});
test("PC3-S4 E04 generated unknown controller rollback",()=>{
  const session=createPC3S3Session({S:{func:null},M:{$obj:7,$rel:"missing-controller"},$rel:[installModel,"$ent/S/func"]});
  const result=rollback(session,executePC3S4,"GLOBAL_NOT_FOUND");
  assert.ok(result.attemptedTrace.some(e=>e.op==="exec-address"&&e.address==="$ent/S/func"));
});
test("PC3-S4 E05 generated self-address cycle rollback",()=>{
  const session=createPC3S3Session({S:{func:null},M:"$ent/S/func",$rel:[installModel,"$ent/S/func"]});
  const result=rollback(session,executePC3S4,"EXECUTION_FUEL_EXHAUSTED");
  assert.ok(result.attemptedTrace.some(e=>e.op==="execution-fuel"&&e.status==="REJECT"));
});

const detachedWrite={$obj:ref("$rel/x"),$rel:[0,{$obj:9,$rel:"=",$sub:ref("$obj")}]};
test("PC3-S4 D01 detached baseline P cannot be written",()=>{
  rejectH(initH({a:{x:1},b:0},{"$rel/a":detachedWrite,"$rel/b":2}),"H_UNPROVEN_INTERFERENCE");
});
test("PC3-S4 D02 detached baseline P may be read through active role",()=>{
  hSuccess(initH({a:{x:1},b:0},{"$rel/a":{$obj:ref("$rel/x"),$rel:[0,copy("$obj")]},"$rel/b":2}),{a:1,b:2});
});
test("PC3-S4 D03 detached branch-born P is local by allocation origin",()=>{
  hSuccess(initH({a:null,b:0},{"$rel/a":[{"$rel/x":1},detachedWrite],"$rel/b":2}),{a:0,b:2});
});
test("PC3-S4 D04 probe work charged separately from actual materialization",()=>{
  const result=hSuccess(historical.controls.find(c=>c.id==="HB01").source,{a:{x:1,y:2},b:{x:3,y:4}});
  const a=result.committedTrace.find(e=>e.op==="execution-accounting");
  assert.equal(a.status,"OK");assert.equal(a.fuelLimit,512);assert.equal(a.materializationLimit,4096);
  assert.equal(a.realFuel+a.probeFuel,a.fuelUsed);
  assert.ok(a.probeFuel>0&&a.realFuel>0&&a.fuelUsed<=512);
  assert.equal(a.materialized,6);assert.equal(a.probeMaterialized,4);
});
for(const c of historical.controls)test("PC3-S4 X "+c.id+" native matched local fixture",()=>{
  const f=c.growth?growthFixture(c.source):null;
  const session=f?f.session:createPC3S3Session(JSON.stringify(c.source),{rawSource:true});
  const result=f?grow(session,f.grant):run(session);
  liveFrames(session,result);
  assert.deepEqual(result.result,c.R);
  const expected=JSON.parse(JSON.stringify(c.source));
  if(Object.hasOwn(c,"Safter"))expected.S=c.Safter;
  assert.deepEqual(projectPlainJSON(result.session.state.mo,session.sourceRoot),expected);
  if(c.Rtag)assert.equal(result.session.numericTags.get(result.session.state.mo.relations.get(result.resultSlot.id).target.id),c.Rtag);
});
