// S5C.1 exploratory historical stage execution, no corpus output.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {projectPlainJSONIndexed} from "../../src/mo-json.js";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {createPC3S3Session,executePC3S4,executePC3S4DeadlineCore} from "../pc2/a1-contextual-json.mjs";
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
 assert.equal(Object.hasOwn(corpus,"MeasValues"),false);
 const stages=perf[2]["$rel/tmp"];
 assert.deepEqual(stages,["#/CalculateMeanValues","#/CalculateTotalValues","#/PrepareFullReport","#/SaveFullReport2","#/SaveShortReport2"]);
 const source={"$rel/tmp":[stages[0]]};
 const t=performance.now(),input=createPC3S3Session(source,{rawRegistry:{"#":raw,performance:perfRaw}});
 const setupMs=Math.round(performance.now()-t),before=digest(input);
 if(global.gc)global.gc();
 phase="native indexed stage execution";
 const resourceProfile={fuel:1048576,materialization:262144};
 const timed=process.argv.includes("--deadline-core");
 const start=performance.now(),run=timed?executePC3S4DeadlineCore(input,{materialization:resourceProfile.materialization,countOperations:true}):executePC3S4(input,{entry:"EXEC",backend:"indexed",resourceProfile});
 const executionMs=Math.round(performance.now()-start),peakRSSKiB=process.resourceUsage().maxRSS;
 phase="observations";
 assert.equal(digest(input),before);
 const trace=run.attemptedTrace;
 const accounting=trace.findLast(e=>e.op==="execution-accounting");
 assert.equal(accounting.fuelLimit,timed?null:resourceProfile.fuel);assert.equal(accounting.materializationLimit,resourceProfile.materialization);
 assert.equal(accounting.fuelUsed,accounting.realFuel+accounting.probeFuel);
 const loads=trace.filter(e=>e.op==="host-load:#:embed");
 assert.equal(loads.length,1);assert.equal(loads[0].status,"OK");
 const n=loads[0].actions.filter(a=>a.op==="createNode").length,p=loads[0].actions.filter(a=>a.op==="createRelation").length;
 assert.equal(n,341743);assert.equal(p,341742);
 const ops={};for(const e of trace)ops[e.op]=(ops[e.op]??0)+1;
 const top=x=>typeof x==="string"&&x.startsWith("#/")?x.split("/").slice(0,2).join("/"):typeof x==="string"&&x.startsWith("$")?"<context>":x===undefined?undefined:"<other>";
 const last=trace.slice(-24).map(e=>({op:e.op,status:e.status,diagnostic:e.diagnostic,address:top(e.address),key:top(e.key),slot:e.slot,frame:e.frame,R:e.R,primitive:e.primitive,kind:e.kind}));
 const addresses=trace.filter(e=>e.op==="exec-address").map(e=>top(e.address));
 const summary={stage:stages[0],sourceHash:hash(JSON.stringify(source)),rows:230,imported:{N:n,P:p},setupMs,executionMs,peakRSSKiB,traceEvents:trace.length,committedEvents:run.committedTrace.length,diagnostic:run.diagnostic,accounting,backend:run.backendAccounting,ops,last,addresses:addresses.slice(-20)};
 if(run.diagnostic!==null){
   assert.strictEqual(run.session,input);assert.equal(digest(run.session),before);assert.deepEqual(run.committedTrace,[]);
   assert.equal(run.backendAccounting.beforeCommit.openSavepoints,0);
   assert.equal(run.backendAccounting.beforeCommit.mo.openSavepoints,0);
   console.log("S5C.1 NATIVE REJECT EXACT ROLLBACK",JSON.stringify(summary));
   console.log("S5C STATUS",JSON.stringify({CalculateMeanValues:"REJECT",CalculateTotalValues:"NOT_RUN",PrepareFullReport:"NOT_RUN",oldStageComparison:"NOT_RUN",S6:"NOT_RUN",stageParity:false}));
 }else{
   phase="successful stage capture";
   assert.ok(process.argv[4],"private capture path required");
   const s=run.session,m=s.state.mo,root=m.relations.get(s.namespace.get("#")).target;
   assert.deepEqual(run.result,{tmp:null});
   assert.deepEqual(s.registry.get("#"),corpus);
   assert.deepEqual(projectPlainJSONIndexed(m,s.sourceRoot),source);
   const full=projectPlainJSONIndexed(m,root);
   const {MeasValues,...original}=full;
   assert.ok(Array.isArray(MeasValues));
   assert.deepEqual(original,corpus);
   const byOwner=new Map();
   for(const [id,p] of m.relations)if(p.owner.sort==="N"&&["key","index"].includes(p.label.kind)){
     let list=byOwner.get(p.owner.id);if(!list)byOwner.set(p.owner.id,list=[]);list.push([id,p]);
   }
   const matches=(byOwner.get(root.id)??[]).filter(([,p])=>p.label.kind==="key"&&p.label.value==="MeasValues");
   assert.equal(matches.length,1);const [slot,relation]=matches[0];
   assert.ok(m.used.P.has(slot));assert.ok(m.used.N.has(relation.target.id));
   assert.ok(!input.state.mo.used.P.has(slot));assert.ok(!input.state.mo.used.N.has(relation.target.id));
   const tags=[];
   function visit(ep,path=[]){
     const n=m.nodes.get(ep.id);
     if(n.kind==="number"){const tag=s.numericTags.get(ep.id);assert.ok(tag);tags.push([JSON.stringify(path),tag]);}
     if(n.kind==="object"||n.kind==="array")for(const [,p] of byOwner.get(ep.id)??[])visit(p.target,[...path,p.label.value]);
   }
   visit(relation.target);
   writeFileSync(process.argv[4],JSON.stringify({stage:stages[0],R:run.result.tmp,MeasValues,tags}),{mode:0o600});
   assert.equal(run.committedTrace.length,run.attemptedTrace.length);
   console.log("S5C.1 NATIVE SUCCESS CANDIDATE",JSON.stringify({...summary,resultHash:hash(JSON.stringify(run.result)),producedRows:MeasValues.length,numericTags:tags.length,producedSlot:slot,producedOwner:relation.target.id}));
   console.log("S5C STATUS",JSON.stringify({CalculateMeanValues:"SUCCESS_NOT_COMPARED",CalculateTotalValues:"NOT_RUN",PrepareFullReport:"NOT_RUN",oldStageComparison:"REQUIRED",S6:"NOT_RUN",stageParity:false}));
 }
}catch(e){
 console.error("S5C.1 WITNESS FAILED",JSON.stringify({phase,diagnostic:e.diagnostic??e.code??e.name,stack:String(e.stack).split("\n").filter(l=>l.trim().startsWith("at ")).slice(0,4)}));
 process.exitCode=1;
}
