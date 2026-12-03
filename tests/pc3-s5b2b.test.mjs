import test from "node:test";
import assert from "node:assert/strict";
import { createPC3S3Session, executePC3S4, snapshotPC2A1Session } from "../research/pc2/a1-contextual-json.mjs";
import { compareIndexedS4 } from "../research/pc3-s5b2b/compare.mjs";
const ref=address=>({$ref:address});
const steps=[
  {$obj:{v:7},$rel:"add_entity",$sub:ref("$rel/name")},
  {$obj:ref("pc2-ent-2/v"),$rel:"=",$sub:ref("$rel/a")},
  {$obj:ref("pc2-ent-2/v"),$rel:"=",$sub:ref("$rel/b")}
];
const options={registry:{"pc2-ent-1":{v:0}}};
const event=(trace,op,name)=>trace.filter(e=>e.op===op&&(name===undefined||e.name===name));

test("S5B2b.2 M01 registry add, load, cache hit and numeric metadata",()=>{
  const s=createPC3S3Session({$rel:steps},options),r=compareIndexedS4(s);
  assert.equal(r.diagnostic,null);assert.deepEqual(r.result,{a:7,b:7,name:"pc2-ent-2"});
  assert.deepEqual([...r.session.registry],[["pc2-ent-1",{v:0}],["pc2-ent-2",{v:7}]]);
  assert.ok(r.session.namespace.has("pc2-ent-2"));assert.equal(r.session.host.nextEntity,3);
  assert.ok(r.session.registryTags.has("pc2-ent-2"));assert.ok(r.session.numericTags.size>s.numericTags.size);
  assert.equal(event(r.committedTrace,"host.add","pc2-ent-2").length,1);
  assert.equal(event(r.committedTrace,"host.load","pc2-ent-2")[0].status,"OK");
  assert.equal(event(r.committedTrace,"host.cache-hit","pc2-ent-2").length,1);
});
test("S5B2b.2 M02 late failure after registry, namespace and counter writes",()=>{
  const s=createPC3S3Session({$rel:[...steps,"missing-controller"]},options),before=snapshotPC2A1Session(s),r=compareIndexedS4(s);
  assert.equal(r.diagnostic,"GLOBAL_NOT_FOUND");assert.equal(snapshotPC2A1Session(r.session),before);
  assert.deepEqual(r.committedTrace,[]);assert.strictEqual(r.session,s);
  for(const op of ["host.add","host.load","host.cache-hit"])assert.equal(event(r.attemptedTrace,op,"pc2-ent-2").length,1);
  assert.equal(r.session.host.nextEntity,1);
});
test("S5B2b.2 M03 H rejects staged host effect and isolates metadata",()=>{
  const s=createPC3S3Session({$rel:{"$rel/a":{$obj:{v:7},$rel:"add_entity"},"$rel/b":2}}),before=snapshotPC2A1Session(s),r=compareIndexedS4(s);
  assert.equal(r.diagnostic,"H_UNPROVEN_INTERFERENCE");assert.equal(snapshotPC2A1Session(r.session),before);
  assert.deepEqual(r.committedTrace,[]);assert.equal(event(r.attemptedTrace,"H-route").length,0);
  assert.equal(event(r.attemptedTrace,"host.add").length,0);assert.ok(r.backendAccounting.metadata.probeWrites>0);
});
test("S5B2b.2 M04 source anchor protection after host load",()=>{
  const s=createPC3S3Session({$obj:ref("ent1/id"),$rel:"=",$sub:ref("$ent")},{registry:{ent1:{id:"ent1"}}}),before=snapshotPC2A1Session(s),r=compareIndexedS4(s);
  assert.equal(r.diagnostic,"PROTECTED_SOURCE_ROOT");assert.equal(snapshotPC2A1Session(r.session),before);
  assert.deepEqual(r.committedTrace,[]);assert.equal(event(r.attemptedTrace,"host.load","ent1")[0].status,"OK");
  assert.equal(event(r.attemptedTrace,"protected-root-guard")[0].status,"REJECT");
});
test("S5B2b.2 M05 nested H baseline, local metadata and shared fuel",()=>{
  const s=createPC3S3Session({$rel:{"$rel/a":{"$rel/x":1,"$rel/y":2},"$rel/b":3}}),r=compareIndexedS4(s);
  assert.equal(r.diagnostic,null);assert.deepEqual(r.result,{a:{x:1,y:2},b:3});
  assert.equal(event(r.committedTrace,"H-route").length,4);
  assert.ok(r.backendAccounting.beforeCommit.mo.baselineReads>0);assert.ok(r.backendAccounting.metadata.probeWrites>0);
  const a=event(r.committedTrace,"execution-accounting")[0];
  assert.ok(a.probeFuel>0);assert.equal(a.realFuel+a.probeFuel,a.fuelUsed);
});
test("S5B2b.2 M06 explicit backend admission, no fallback",()=>{
  const s=createPC3S3Session({$obj:7,$rel:"="}),before=snapshotPC2A1Session(s);
  const r=executePC3S4(s,{entry:"EXEC",backend:"unknown"});
  assert.equal(r.diagnostic,"INVALID_EXECUTION_BACKEND");assert.deepEqual(r.attemptedTrace,[]);assert.deepEqual(r.committedTrace,[]);
  assert.strictEqual(r.session,s);assert.equal(snapshotPC2A1Session(s),before);
  assert.deepEqual(executePC3S4(s,{entry:"EXEC"}),executePC3S4(s,{entry:"EXEC",backend:"reference"}));
});
