// Full unmodified historical wrapper via genuine registry EXEC, one transaction.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {projectPlainJSONIndexed} from "../../src/mo-json.js";
import {createPC3S3Session,executePC3S4DeadlineCore} from "../pc2/a1-contextual-json.mjs";
const hash=s=>createHash("sha256").update(s).digest("hex");
function digest(s){
 const h=createHash("sha256"),add=v=>h.update(JSON.stringify(v)+"\n");
 const m=s.state.mo;
 for(const [name,map] of [["nodes",m.nodes],["relations",m.relations],["usedN",m.used.N],["usedP",m.used.P],["frames",s.state.frames],["usedFrames",s.state.usedFrames],["registry",s.registry],["namespace",s.namespace],["numericTags",s.numericTags],["registryTags",s.registryTags]]){
  add(name);add(map.size);for(const v of map)add(v);
 }
 add(m.roots);add(s.sourceRoot);add(s.allocator);add(s.host);
 return h.digest("hex");
}

let phase="admission";
try{
 const raw=readFileSync(process.argv[2],"utf8"),perfRaw=readFileSync(process.argv[3],"utf8"),out=process.argv[4];
 const corpus=JSON.parse(raw),perf=JSON.parse(perfRaw);
 const keys=["MeasValues","TotalValues","FullReport","ShortReport"];
 const stages=["#/CalculateMeanValues","#/CalculateTotalValues","#/PrepareFullReport","#/SaveFullReport2","#/SaveShortReport2"];
 assert.deepEqual(perf[2]["$rel/tmp"],stages);
 assert.equal(corpus.MeasProcessed.length,230);
 for(const key of keys)assert.equal(Object.hasOwn(corpus,key),false);
 const input=createPC3S3Session("performance",{rawRegistry:{"#":raw,performance:perfRaw}});
 const before=digest(input);if(global.gc)global.gc();
 const materialization=262144,growthGrant={iteratorAddress:"#/PrepareFullReport/4",targetAddress:"#/MeasValues"};
 phase="execution";
 const pc4Profile=process.env.HTML_RVM_PC4_PROFILE;
 if(pc4Profile!==undefined)assert.equal(pc4Profile,"role-forms-v1");
 console.log("S6a OBSERVED EXECUTION PROFILE",pc4Profile??"PC3 default");
 const start=performance.now(),run=executePC3S4DeadlineCore(input,{materialization,growthGrant,countOperations:true,clockProfile:"steady_clock/microseconds",pc4Profile});
 const executionMs=Math.round(performance.now()-start),peakRSSKiB=process.resourceUsage().maxRSS;
 phase="observations";
 assert.equal(digest(input),before);
 if(run.diagnostic!==null){
   assert.strictEqual(run.session,input);assert.deepEqual(run.committedTrace,[]);
   assert.equal(run.backendAccounting.beforeCommit.openSavepoints,0);
   assert.equal(run.backendAccounting.beforeCommit.mo.openSavepoints,0);
   console.error("S6a HISTORICAL REJECT EXACT ROLLBACK",JSON.stringify({diagnostic:run.diagnostic,executionMs,peakRSSKiB,traceEvents:run.attemptedTrace.length,stages:run.attemptedTrace.filter(e=>e.op==="exec-address"&&stages.includes(e.address)).map(e=>e.address)}));
   process.exitCode=1;
 }else{
   const trace=run.committedTrace,s=run.session,m=s.state.mo;
   assert.equal(trace.length,run.attemptedTrace.length);
   const stageEntries=trace.filter(e=>e.op==="exec-address"&&stages.includes(e.address)).map(e=>e.address);
   assert.deepEqual(stageEntries,stages);
   const loads=trace.filter(e=>e.op==="host.load").map(e=>[e.name,e.status]);
   assert.deepEqual(loads,[["performance","OK"],["#","OK"]]);
   const clocks=trace.filter(e=>e.op==="host.clock");
   assert.equal(clocks.length,2);
   const times=clocks.map(e=>e.value);
   assert.ok(times.every(Number.isSafeInteger));assert.ok(times[1]>=times[0]);
   assert.equal(run.result.test_duration,times[1]-times[0]);
   assert.equal(run.result.meas_count,230);assert.equal(run.result.report.length,7);
   assert.equal(run.backendAccounting.beforeCommit.openSavepoints,0);
   assert.equal(run.backendAccounting.beforeCommit.mo.openSavepoints,0);
   const accounting=trace.findLast(e=>e.op==="execution-accounting");
   assert.equal(accounting.fuelLimit,null);assert.equal(accounting.materializationLimit,materialization);
   assert.equal(accounting.fuelUsed,accounting.realFuel+accounting.probeFuel);
   const growth=trace.filter(e=>e.op==="get-growth-use");
   assert.equal(growth.length,770);assert.equal(trace.filter(e=>e.op==="get-growth-grant").length,1);
   const root=m.relations.get(s.namespace.get("#")).target;
   const byOwner=new Map();
   for(const [id,p] of m.relations)if(p.owner.sort==="N"&&["key","index"].includes(p.label.kind)){
     let list=byOwner.get(p.owner.id);if(!list)byOwner.set(p.owner.id,list=[]);list.push([id,p]);
   }
   const tags=[];
   function visit(ep,path){
     const n=m.nodes.get(ep.id);
     if(n.kind==="number"){const tag=s.numericTags.get(ep.id);assert.ok(tag);tags.push([JSON.stringify(path),tag]);}
     if(n.kind==="object"||n.kind==="array")for(const [,p] of byOwner.get(ep.id)??[])visit(p.target,[...path,p.label.value]);
   }
   const produced={};
   for(const key of keys){
     const matches=(byOwner.get(root.id)??[]).filter(([,p])=>p.label.kind==="key"&&p.label.value===key);
     assert.equal(matches.length,1);const [slot,p]=matches[0];
     assert.ok(!input.state.mo.used.P.has(slot)&&!input.state.mo.used.N.has(p.target.id));
     produced[key]=projectPlainJSONIndexed(m,p.target);visit(p.target,["produced",key]);
   }
   assert.equal(produced.MeasValues.length,1000);assert.equal(produced.FullReport.length,1002);
   assert.equal(produced.ShortReport.length,7);assert.equal(Object.keys(produced.TotalValues).length,6);
   visit(m.relations.get(run.resultSlot.id).target,["result"]);
   assert.equal(new Map(tags).get(JSON.stringify(["result","test_duration"])),"signed");
   assert.deepEqual(s.registry.get("#"),corpus);
   assert.deepEqual(s.registry.get("performance"),perf);
   assert.equal(projectPlainJSONIndexed(m,s.sourceRoot),"performance");
   writeFileSync(out,JSON.stringify({result:run.result,produced,tags,times,loads,stageEntries}),{flag:"wx",mode:0o600});
   console.log("S6a NATIVE SUCCESS CANDIDATE",JSON.stringify({executionMs,peakRSSKiB,traceEvents:trace.length,accounting,stageEntries,loads,clockObservations:times.length,numericTags:tags.length}));
 }
}catch(e){
 console.error("S6a WITNESS FAILED",JSON.stringify({phase,diagnostic:e.diagnostic??e.code??e.name,stack:String(e.stack).split("\n").filter(l=>l.trim().startsWith("at ")).slice(0,4)}));
 process.exitCode=1;
}
