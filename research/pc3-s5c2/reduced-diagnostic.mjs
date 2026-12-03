// Small, explicitly synthetic witness; actual pinned program, not historical data.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createPC3S3Session,executePC3S4DeadlineCore,snapshotPC2A1Session} from "../pc2/a1-contextual-json.mjs";
const old=JSON.parse(readFileSync(process.argv[2],"utf8"));
const registry={};
for(const key of ["CalculateTotalValues","CalcStatistic","MeanNumber","zero","fzero"]){
 assert.ok(Object.hasOwn(old,key));registry[key]=old[key];
}
registry.MeasValues=Array.from({length:2},(_,i)=>Object.fromEntries(["param1","param6","param11","param7","param12","param9"].map(k=>[k,{mean:i+1,meas_count:2,success_count:2,etalon:i+2,delta:1,corr:(i+1)*(i+2),sqmean:(i+1)**2,sqetalon:(i+2)**2,sqdelta:1}])));
const input=createPC3S3Session({"$rel/tmp":["#/CalculateTotalValues"]},{rawRegistry:{"#":JSON.stringify(registry)}});
const before=snapshotPC2A1Session(input);
const run=executePC3S4DeadlineCore(input,{materialization:262144,countOperations:true});
assert.equal(snapshotPC2A1Session(input),before);
if(run.diagnostic!==null){assert.strictEqual(run.session,input);assert.deepEqual(run.committedTrace,[]);}
console.log("S5C.2 REDUCED SYNTHETIC",JSON.stringify({rows:2,diagnostic:run.diagnostic,committedEvents:run.committedTrace.length,attemptedEvents:run.attemptedTrace.length,accounting:run.attemptedTrace.findLast(e=>e.op==="execution-accounting")}));
