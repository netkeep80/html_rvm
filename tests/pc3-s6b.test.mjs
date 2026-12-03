import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createPC3S3Session,executePC3S4DeadlineCore,snapshotPC2A1Session} from "../research/pc2/a1-contextual-json.mjs";
import {executePC3S4Timed} from "../research/pc3-s5c1/deadline.mjs";
const cases=JSON.parse(readFileSync(new URL("../research/pc3-s6b/fixtures.json",import.meta.url),"utf8"));
const opts={s6bProfile:"exceptions-output"};
const prints=trace=>trace.filter(e=>e.op==="host.print").map(e=>e.value);
for(const f of cases)test("S6b.1 "+f.id,()=>{
 const input=createPC3S3Session(f.rawSource??f.source,{rawSource:!!f.rawSource}),before=snapshotPC2A1Session(input);
 const r=executePC3S4DeadlineCore(input,opts);
 assert.equal(snapshotPC2A1Session(input),before);assert.equal(r.diagnostic,f.diagnostic??null);
 assert.deepEqual(r.result,f.result??null);
 assert.deepEqual(prints(r.committedTrace),f.prints??[]);
 assert.deepEqual(prints(r.attemptedTrace),f.attemptedPrints??f.prints??[]);
 if(f.diagnostic){assert.strictEqual(r.session,input);assert.deepEqual(r.committedTrace,[]);}
 else {
  assert.equal(r.session.state.frames.size,1);
  if(f.tag)assert.equal(r.session.numericTags.get(r.session.state.mo.relations.get(r.resultSlot.id).target.id),f.tag);
  if(f.registryAdd)assert.deepEqual(r.session.registry.get("pc2-ent-1"),{x:1});
 }
});
test("S6b.1 opt-in and invalid profile",()=>{
 for(const name of ["throw","catch","print"]){const input=createPC3S3Session(name);
  assert.equal(executePC3S4DeadlineCore(input).diagnostic,"GLOBAL_NOT_FOUND");
  assert.equal(executePC3S4DeadlineCore(input,{s6bProfile:"invalid"}).diagnostic,"INVALID_S6B_PROFILE");
 }
});
test("S6b.1 actual isolated worker commits receipts only on success",async()=>{
 const input=createPC3S3Session([{$obj:"x",$rel:"print"},1]);
 const r=await executePC3S4Timed(input,{...opts,maxTimeMs:10000});
 assert.equal(r.diagnostic,null);assert.deepEqual(prints(r.committedTrace),["x"]);
 const bad=createPC3S3Session([{$obj:"x",$rel:"print"},"missing-controller"]);
 const failure=await executePC3S4Timed(bad,{...opts,maxTimeMs:10000});
 assert.equal(failure.diagnostic,"GLOBAL_NOT_FOUND");assert.deepEqual(failure.committedTrace,[]);assert.strictEqual(failure.session,bad);
});
