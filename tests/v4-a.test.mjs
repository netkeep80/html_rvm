import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {semanticControls,dense} from "../research/v4-a/measure.mjs";
import {plan,summarize} from "../research/v4-a/run.mjs";
test("V4-A exact PJ subset semantic controls",()=>assert.deepEqual(semanticControls(),[{profile:"aggregate",matched:6,excluded:16},{profile:"hybrid",matched:22,excluded:0}]));
test("V4-A frozen plan and no dense sparse allocation",()=>{
 const p=plan();assert.equal(p.length,54);assert.equal(new Set(p.map(x=>JSON.stringify(x))).size,54);
 assert.equal(p.filter(x=>x.n===1000000000).length,6);
 assert.deepEqual([dense(100).nodes.length,dense(100).relations.length],[101,100]);
 assert.throws(()=>summarize([]));
});
test("V4-A actual isolated small measurement cells",()=>{
 const rows=[];
 for(const profile of ["reference","indexed","aggregate","hybrid","D-explicit","D-virtual","sparse-S0","sparse-S1"]){
  const s=spawnSync(process.execPath,["--expose-gc",new URL("../research/v4-a/run.mjs",import.meta.url).pathname,"--cell",profile,"8","1"],{encoding:"utf8",timeout:15000});
  assert.equal(s.status,0,s.stderr);rows.push(JSON.parse(s.stdout));
 }
 assert.equal(new Set(rows.slice(0,4).map(r=>r.initial.digest)).size,1);
 assert.equal(new Set(rows.slice(0,4).map(r=>r.ops.afterDigest)).size,1);
 assert.equal(rows[4].initial.digest,rows[5].initial.digest);
 assert.deepEqual(rows.slice(6).map(r=>r.initial.counts.Pmat),[5,5]);
});
