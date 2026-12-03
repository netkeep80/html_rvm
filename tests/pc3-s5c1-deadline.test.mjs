import test from "node:test";
import assert from "node:assert/strict";
import {createPC3S3Session,executePC3S4,snapshotPC2A1Session} from "../research/pc2/a1-contextual-json.mjs";
import {executePC3S4Timed,runDeadlineWorker} from "../research/pc3-s5c1/deadline.mjs";
const make=source=>createPC3S3Session(source);
const acc=r=>r.attemptedTrace.findLast(e=>e.op==="execution-accounting");
const timed=(s,options={})=>executePC3S4Timed(s,{maxTimeMs:30000,...options});
function rollback(s,r,d,before){
 assert.equal(r.diagnostic,d);assert.strictEqual(r.session,s);
 assert.deepEqual(r.committedTrace,[]);assert.equal(snapshotPC2A1Session(s),before);
}
function normalize(r){
 const {session,...rest}=r;
 const trace=t=>t.map(e=>e.op==="execution-accounting"?{...e,fuelLimit:null}:e);
 return {...rest,session:snapshotPC2A1Session(session),attemptedTrace:trace(rest.attemptedTrace),committedTrace:trace(rest.committedTrace)};
}
test("D01 invalid deadline is pre-execution refusal",async()=>{
 const s=make(7),before=snapshotPC2A1Session(s);
 for(const maxTimeMs of [undefined,0,-1,1.5,NaN,Infinity,2147483648,"10"]){
   const r=await executePC3S4Timed(s,{maxTimeMs});rollback(s,r,"INVALID_EXECUTION_DEADLINE",before);assert.deepEqual(r.attemptedTrace,[]);
 }
});
test("D02 timed execution crosses frozen fuel boundary; telemetry optional",async()=>{
 const s=make(Array(520).fill(null)),before=snapshotPC2A1Session(s);
 const old=executePC3S4(s,{entry:"EXEC",backend:"indexed"});
 rollback(s,old,"EXECUTION_FUEL_EXHAUSTED",before);
 const r=await timed(s,{countOperations:true});
 assert.equal(r.diagnostic,null);assert.equal(acc(r).fuelLimit,null);assert.ok(acc(r).fuelUsed>512);
 const legacy=executePC3S4(s,{entry:"EXEC",backend:"indexed",resourceProfile:{fuel:1024,materialization:4096}});
 assert.deepEqual(normalize(r),normalize(legacy));
 const off=await timed(s);
 assert.equal(off.diagnostic,null);assert.equal(acc(off).fuelUsed,null);assert.equal(acc(off).probeFuel,null);
 assert.equal(snapshotPC2A1Session(off.session),snapshotPC2A1Session(r.session));
 assert.equal(snapshotPC2A1Session(s),before);
});
test("D03 H and diagnostics exact; optional operation accounting includes probes",async()=>{
 for(const source of [{"$rel/a":{"$rel/x":1,"$rel/y":2},"$rel/b":3},{"$rel/a":{$obj:{$ref:"$rel/b"},$rel:"="},"$rel/b":2}]){
   const s=make(source),before=snapshotPC2A1Session(s);
   const legacy=executePC3S4(s,{entry:"EXEC",backend:"indexed"});
   const r=await timed(s,{countOperations:true});
   assert.deepEqual(normalize(r),normalize(legacy));
   if(r.diagnostic===null){assert.ok(acc(r).probeFuel>0);assert.equal(acc(r).fuelUsed,acc(r).probeFuel+acc(r).realFuel);}
   else assert.strictEqual(r.session,s);
   assert.equal(snapshotPC2A1Session(s),before);
 }
});
test("D04 external watchdog kills a busy worker",async()=>{
 const r=await runDeadlineWorker(new URL("./fixtures/pc3-deadline-spin.mjs",import.meta.url),null,1000);
 assert.equal(r.status,"EXECUTION_TIMEOUT");assert.equal(Object.hasOwn(r,"value"),false);
});
test("D05 deadline discards real interpreter candidate",async()=>{
 const s=make(Array(520).fill(null)),before=snapshotPC2A1Session(s);
 const r=await timed(s,{maxTimeMs:1});rollback(s,r,"EXECUTION_TIMEOUT",before);assert.deepEqual(r.attemptedTrace,[]);
});
test("D06 shape and materialization policy are independent",async()=>{
 for(const [source,materialization] of [[{"$rel/a":1,"$rel/b":2},1],[{"$rel/4096":7},16384]]){
   const s=make(source),before=snapshotPC2A1Session(s);
   rollback(s,await timed(s,{materialization}),"MATERIALIZATION_LIMIT",before);
 }
});
