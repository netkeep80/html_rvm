import assert from "node:assert/strict";
import test from "node:test";
import { executeMO, Role, P } from "../src/mo-core.js";
import { projectPlainJSON } from "../src/mo-json.js";
import { createFrame, validateE1State } from "../research/pc1/e1-witness.mjs";
import { createPC3S3Session, executePC3S3, executePC3S4, snapshotPC2A1Session } from "../research/pc2/a1-contextual-json.mjs";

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
