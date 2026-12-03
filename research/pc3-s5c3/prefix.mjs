// S5C.3 exploratory historical stage execution, no corpus output.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {projectPlainJSONIndexed} from "../../src/mo-json.js";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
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
 const raw=readFileSync(process.argv[2],"utf8"),perfRaw=readFileSync(process.argv[3],"utf8");
 const corpus=JSON.parse(raw),perf=JSON.parse(perfRaw);
 assert.equal(corpus.MeasProcessed.length,230);
 for(const key of ["MeasValues","TotalValues","FullReport","ShortReport"])assert.equal(Object.hasOwn(corpus,key),false);
 const stages=perf[2]["$rel/tmp"];
 assert.deepEqual(stages,["#/CalculateMeanValues","#/CalculateTotalValues","#/PrepareFullReport","#/SaveFullReport2","#/SaveShortReport2"]);
 const prefix=stages.slice(0,3),source={"$rel/tmp":prefix};
 const t=performance.now(),input=createPC3S3Session(source,{rawRegistry:{"#":raw,performance:perfRaw}});
 const setupMs=Math.round(performance.now()-t),before=digest(input);
 if(global.gc)global.gc();
 phase="native indexed stage execution";
 const materialization=262144;
 const growthGrant={iteratorAddress:"#/PrepareFullReport/4",targetAddress:"#/MeasValues"};
 const start=performance.now(),run=executePC3S4DeadlineCore(input,{materialization,countOperations:true,growthGrant});
 const executionMs=Math.round(performance.now()-start),peakRSSKiB=process.resourceUsage().maxRSS;
 phase="observations";
 assert.equal(digest(input),before);
 const trace=run.attemptedTrace;
 const accounting=trace.findLast(e=>e.op==="execution-accounting");
 assert.equal(accounting.fuelLimit,null);assert.equal(accounting.materializationLimit,materialization);
 assert.equal(accounting.fuelUsed,accounting.realFuel+accounting.probeFuel);
 const loads=trace.filter(e=>e.op==="host-load:#:embed");
 assert.equal(loads.length,1);assert.equal(loads[0].status,"OK");
 const n=loads[0].actions.filter(a=>a.op==="createNode").length,p=loads[0].actions.filter(a=>a.op==="createRelation").length;
 assert.equal(n,341743);assert.equal(p,341742);
 const ops={};for(const e of trace)ops[e.op]=(ops[e.op]??0)+1;
 const top=x=>typeof x==="string"&&x.startsWith("#/")?x.split("/").slice(0,2).join("/"):typeof x==="string"&&x.startsWith("$")?"<context>":x===undefined?undefined:"<other>";
 const last=trace.slice(-24).map(e=>({op:e.op,status:e.status,diagnostic:e.diagnostic,address:top(e.address),key:top(e.key),slot:e.slot,frame:e.frame,R:e.R,primitive:e.primitive,kind:e.kind}));
 const addresses=trace.filter(e=>e.op==="exec-address").map(e=>top(e.address));
 const stageEntries=addresses.filter(a=>stages.includes(a));
 assert.ok(stageEntries.every((v,i)=>v===prefix[i]));
 const grants=trace.filter(e=>e.op==="get-growth-grant");
 const growthEvents=trace.filter(e=>e.op==="pc3-get-granted-growth");
 const growthUses=trace.filter(e=>e.op==="get-growth-use");
 const growth={grants,uses:growthUses.length,added:growthEvents.reduce((n,e)=>n+e.actions.filter(a=>a.op==="createRelation").length,0)};
 const summary={growth,stage:stages[2],stageEntries,sourceHash:hash(JSON.stringify(source)),rows:230,imported:{N:n,P:p},setupMs,executionMs,peakRSSKiB,traceEvents:trace.length,committedEvents:run.committedTrace.length,diagnostic:run.diagnostic,accounting,backend:run.backendAccounting,ops,last,addresses:addresses.slice(-20)};
 if(run.diagnostic!==null){
   assert.strictEqual(run.session,input);assert.equal(digest(run.session),before);assert.deepEqual(run.committedTrace,[]);
   assert.equal(run.backendAccounting.beforeCommit.openSavepoints,0);
   assert.equal(run.backendAccounting.beforeCommit.mo.openSavepoints,0);
   console.log("S5C.3 NATIVE REJECT EXACT ROLLBACK",JSON.stringify(summary));
   console.log("S5C STATUS",JSON.stringify({prefix:"REJECT_EXACT_ROLLBACK",stageEntries,SaveFullReport2:"NOT_RUN",oldStageComparison:"NOT_RUN",S6:"NOT_RUN",stageParity:false}));
 }else{
   phase="successful stage capture";
   assert.ok(process.argv[4],"private capture path required");
   const s=run.session,m=s.state.mo,root=m.relations.get(s.namespace.get("#")).target;
   assert.deepEqual(Object.keys(run.result),["tmp"]);
   assert.ok(run.result.tmp&&typeof run.result.tmp==="object");
   assert.deepEqual(s.registry.get("#"),corpus);
   assert.deepEqual(projectPlainJSONIndexed(m,s.sourceRoot),source);
   const full=projectPlainJSONIndexed(m,root);
   const {MeasValues,TotalValues,FullReport,...original}=full;
   assert.ok(Array.isArray(MeasValues));assert.ok(Object.hasOwn(full,"TotalValues"));
   assert.deepEqual(stageEntries,prefix);
   const originalChangedKeys=[...new Set([...Object.keys(original),...Object.keys(corpus)])].filter(k=>!Object.hasOwn(original,k)||!Object.hasOwn(corpus,k)||JSON.stringify(original[k])!==JSON.stringify(corpus[k]));
   assert.equal(MeasValues.length,1000);
   assert.ok(MeasValues.slice(230).every(v=>v===null));
   assert.equal(Object.keys(TotalValues).length,6);
   assert.equal(FullReport.length,1002);
   assert.equal(Object.hasOwn(full,"ShortReport"),false);
   assert.equal(grants.length,1);assert.equal(growth.added,770);assert.equal(growth.uses,770);
   const grant=grants[0];
   assert.equal(m.relations.get(grant.slot).target.id,grant.owner);
   const prior=new Map(),initialTargets=new Map(),added=new Map();
   let admitted=false;
   for(const event of trace){
     if(event===grant)admitted=true;
     for(const a of event.actions??(event.action?[event.action]:[])){
       if(a.op==="createRelation"&&a.owner?.sort==="N"&&a.owner.id===grant.owner&&a.label?.kind==="index"){
         if(!admitted){assert.ok(a.label.value<230);prior.set(a.id,a.label.value);initialTargets.set(a.id,a.target);}
         else{assert.equal(event.op,"pc3-get-granted-growth");assert.ok(a.label.value>=230);added.set(a.id,a.label.value);}
       }
       if(prior.has(a.id)&&a.op==="rebindRelation"){
         assert.equal(admitted,false,"original item binding mutated after grant");
         initialTargets.set(a.id,a.target);
       }
       if(prior.has(a.id)&&a.op==="deleteRelation")assert.fail("original item removed");
     }
   }
   assert.equal(prior.size,230);assert.equal(added.size,770);
   for(const [id,index] of prior){const p=m.relations.get(id);assert.equal(p.label.value,index);assert.deepEqual(p.target,initialTargets.get(id));}
   for(const [id,index] of added){const p=m.relations.get(id);assert.equal(p.label.value,index);assert.equal(m.nodes.get(p.target.id).kind,"null");}
   const produced={MeasValues,TotalValues,FullReport};
   const byOwner=new Map();
   for(const [id,p] of m.relations)if(p.owner.sort==="N"&&["key","index"].includes(p.label.kind)){
     let list=byOwner.get(p.owner.id);if(!list)byOwner.set(p.owner.id,list=[]);list.push([id,p]);
   }
   const bindings={};
   const tags=[];
   function visit(ep,path=[]){
     const n=m.nodes.get(ep.id);
     if(n.kind==="number"){const tag=s.numericTags.get(ep.id);assert.ok(tag);tags.push([JSON.stringify(path),tag]);}
     if(n.kind==="object"||n.kind==="array")for(const [,p] of byOwner.get(ep.id)??[])visit(p.target,[...path,p.label.value]);
   }
   for(const key of Object.keys(produced)){
     const matches=(byOwner.get(root.id)??[]).filter(([,p])=>p.label.kind==="key"&&p.label.value===key);
     assert.equal(matches.length,1);const [slot,relation]=matches[0];
     assert.ok(m.used.P.has(slot));assert.ok(m.used.N.has(relation.target.id));
     assert.ok(!input.state.mo.used.P.has(slot));assert.ok(!input.state.mo.used.N.has(relation.target.id));
     bindings[key]={slot,owner:relation.target.id};visit(relation.target,["produced",key]);
   }
   const resultRoot=m.relations.get(run.resultSlot.id).target;
   const tmp=(byOwner.get(resultRoot.id)??[]).filter(([,p])=>p.label.kind==="key"&&p.label.value==="tmp");
   assert.equal(tmp.length,1);visit(tmp[0][1].target,["R"]);
   assert.equal(run.backendAccounting.beforeCommit.openSavepoints,0);
   assert.equal(run.backendAccounting.beforeCommit.mo.openSavepoints,0);
   writeFileSync(process.argv[4],JSON.stringify({stage:stages[2],R:run.result.tmp,produced,tags}),{mode:0o600});
   assert.equal(run.committedTrace.length,run.attemptedTrace.length);
   console.log("S5C.3 NATIVE SUCCESS CANDIDATE",JSON.stringify({...summary,resultHash:hash(JSON.stringify(run.result)),producedRows:MeasValues.length,fullReportRows:FullReport.length,totalKeys:Object.keys(TotalValues??{}).length,numericTags:tags.length,bindings,originalChangedKeys}));
   console.log("S5C STATUS",JSON.stringify({prefix:"SUCCESS_NOT_COMPARED",stageEntries,SaveFullReport2:"NOT_RUN",oldStageComparison:"REQUIRED",S6:"NOT_RUN",stageParity:false}));
 }
}catch(e){
 console.error("S5C.3 WITNESS FAILED",JSON.stringify({phase,diagnostic:e.diagnostic??e.code??e.name,stack:String(e.stack).split("\n").filter(l=>l.trim().startsWith("at ")).slice(0,4)}));
 process.exitCode=1;
}
