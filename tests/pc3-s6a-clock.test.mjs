import test from "node:test";
import assert from "node:assert/strict";
import {createPC3S3Session,executePC3S4DeadlineCore,snapshotPC2A1Session} from "../research/pc2/a1-contextual-json.mjs";
import {executePC3S4Timed} from "../research/pc3-s5c1/deadline.mjs";
const clock="steady_clock/microseconds",ref=$ref=>({$ref});
// Historical duration uses the outer R via O, as in performance.json.
const model=[{"$rel/start":clock},{"$rel/end":clock},{$obj:ref("$rel"),$rel:{"$rel/duration":{$obj:ref("$obj/start"),$rel:"-",$sub:ref("$obj/end")}}}];
function run(source,values,extra={}){
 const input=createPC3S3Session(source),before=snapshotPC2A1Session(input);
 let calls=0;
 const result=executePC3S4DeadlineCore(input,{clockProfile:clock,clockRead:()=>values[calls++],...extra});
 assert.equal(snapshotPC2A1Session(input),before);
 if(result.diagnostic!==null){assert.strictEqual(result.session,input);assert.deepEqual(result.committedTrace,[]);}
 return {input,result,calls};
}
test("S6a D01 default clock remains unadmitted",()=>{
 const input=createPC3S3Session(clock);
 const r=executePC3S4DeadlineCore(input);
 assert.equal(r.diagnostic,"GLOBAL_NOT_FOUND");assert.strictEqual(r.session,input);
 assert.equal(r.attemptedTrace.filter(e=>e.op==="host.clock").length,0);
});
test("S6a D02 signed reading, real subtraction and exact receipts",()=>{
 const {result:r,calls}=run(model,[-7,12]);
 assert.equal(r.diagnostic,null);assert.equal(calls,2);
 assert.deepEqual(r.result,{start:-7,end:12,duration:19});
 assert.deepEqual(r.committedTrace.filter(e=>e.op==="host.clock").map(e=>e.value),[-7,12]);
 const m=r.session.state.mo,root=m.relations.get(r.resultSlot.id).target.id;
 for(const p of m.relations.values())if(p.owner.sort==="N"&&p.owner.id===root&&p.label.kind==="key")
  assert.equal(r.session.numericTags.get(p.target.id),"signed");
});
test("S6a D03 zero elapsed is legal",()=>{const {result:r}=run(model,[13,13]);assert.equal(r.diagnostic,null);assert.equal(r.result.duration,0);});
test("S6a D04 invalid readings reject",()=>{
 for(const value of [NaN,Infinity,1.5,Number.MAX_SAFE_INTEGER+1,"7",-0,undefined]){
  const {result:r,calls}=run(clock,[value]);assert.equal(calls,1);assert.equal(r.diagnostic,"CLOCK_INVALID_READING");
 }
});
test("S6a D05 unavailable reader rejects",()=>{
 for(const reader of [null,()=>{throw Error("private");}]){
  const {result:r}=run(clock,[],{clockRead:reader});assert.equal(r.diagnostic,"CLOCK_UNAVAILABLE");
 }
});
test("S6a D06 decreasing observation and overflow rollback",()=>{
 const a=run(model,[12,11]);assert.equal(a.result.diagnostic,"CLOCK_DECREASING");assert.equal(a.calls,2);
 const b=run(model,[Number.MIN_SAFE_INTEGER,Number.MAX_SAFE_INTEGER]);assert.equal(b.result.diagnostic,"NUMERIC_RANGE");
});
test("S6a D07 no host read in H independence proof",()=>{
 const a=run({"$rel/a":clock,"$rel/b":1},[1]);assert.equal(a.result.diagnostic,"CLOCK_H_UNPROVEN_EFFECT");assert.equal(a.calls,0);
});
test("S6a D08 no host read under iterator capability",()=>{
 const a=run({$obj:[1],$rel:"foreachobj",$sub:clock},[1]);assert.equal(a.result.diagnostic,"ITERATOR_UNPROVEN_EFFECT");assert.equal(a.calls,0);
});
test("S6a D09 late rejection discards committed trace",()=>{
 const a=run([clock,"missing-controller"],[5]);assert.equal(a.result.diagnostic,"GLOBAL_NOT_FOUND");assert.equal(a.calls,1);
 assert.equal(a.result.attemptedTrace.filter(e=>e.op==="host.clock").length,1);
});
test("S6a D10 actual worker clock and unchanged default deadline entry",async()=>{
 const input=createPC3S3Session(model),before=snapshotPC2A1Session(input);
 const r=await executePC3S4Timed(input,{maxTimeMs:10000,clockProfile:clock});
 assert.equal(r.diagnostic,null);assert.ok(r.result.end>=r.result.start);
 assert.equal(r.result.duration,r.result.end-r.result.start);
 assert.equal(snapshotPC2A1Session(input),before);
 const disabled=await executePC3S4Timed(input,{maxTimeMs:10000});
 assert.equal(disabled.diagnostic,"GLOBAL_NOT_FOUND");assert.strictEqual(disabled.session,input);
});
test("S6a D11 invalid profile rejected before work",()=>{
 const input=createPC3S3Session(clock);
 for(const opts of [{clockProfile:"other"},{clockRead:()=>1}]){
  const r=executePC3S4DeadlineCore(input,opts);assert.equal(r.diagnostic,"INVALID_CLOCK_PROFILE");assert.strictEqual(r.session,input);
 }
});
