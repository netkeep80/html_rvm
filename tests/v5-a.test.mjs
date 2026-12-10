import test from "node:test";
import assert from "node:assert/strict";
import {initialize} from "../research/pj-x2a/carrier.mjs";
import {controls,lazy} from "../research/v5-a/controls.mjs";
import {plan,summarize} from "../research/v5-a/run.mjs";
import {spawnSync} from "node:child_process";
test("V5-A exact PJ subset and new map lifecycle/rollback controls",()=>{
 const c=controls();assert.deepEqual(c.map(x=>[x.old,x.newSteps]),[[6,14],[6,14],[22,23],[22,23]]);
});
test("V5-A absent physical maps remain absent through observation",()=>{
 const c=initialize({value:[]},false,lazy);assert.equal(c.count().memberMaps,0);
 assert.deepEqual(c.observe().V,[{status:"OK",value:[]}]);assert.equal(c.count().memberMaps,0);
 assert.throws(()=>initialize({value:[]},false,"unknown"),/OUT_OF_SCOPE_LAYOUT/);
});
test("V5-A frozen paired order and complete denominator",()=>{
 const p=plan();assert.equal(p.length,36);assert.equal(new Set(p.map(x=>JSON.stringify(x))).size,36);
 assert.deepEqual(p.slice(0,6).map(x=>x.layout),["eager",lazy,lazy,"eager","eager",lazy]);assert.throws(()=>summarize([]));
});
test("V5-A native isolated small cells compare exact G and rollback",()=>{
 for(const profile of ["aggregate","hybrid"]){
  const rs=["eager",lazy].map(layout=>{
   const p=spawnSync(process.execPath,["--expose-gc",new URL("../research/v5-a/run.mjs",import.meta.url).pathname,"--cell",profile,"8","1",layout],{encoding:"utf8",timeout:15000});
   assert.equal(p.status,0,p.stderr);return JSON.parse(p.stdout);
  });
  assert.equal(rs[0].initial.digest,rs[1].initial.digest);assert.equal(rs[0].ops.afterDigest,rs[1].ops.afterDigest);
  assert.deepEqual(rs.map(r=>r.initial.counts.memberMaps),[9,1]);assert.ok(rs.every(r=>r.ops.rollbackExact));
 }
});
