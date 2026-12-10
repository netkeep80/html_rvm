import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {cpus,platform,arch,release} from "node:os";
import {writeFileSync,mkdirSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {runCell} from "../v4-a/measure.mjs";
import {controls,lazy} from "./controls.mjs";
const self=fileURLToPath(import.meta.url);
export function plan(){
 return ["aggregate","hybrid"].flatMap(profile=>[100,1000,10000].flatMap(n=>[1,2,3].flatMap(rep=>(rep===2?[lazy,"eager"]:["eager",lazy]).map(layout=>({profile,n,rep,layout})))));
}
const stats=xs=>{const a=[...xs].sort((a,b)=>a-b);assert.equal(a.length,3);assert.ok(a.every(Number.isFinite));return {min:a[0],median:a[1],max:a[2]};};
const finite=v=>typeof v==="number"&&Number.isFinite(v);
function counts(n,layout){
 return {containerCells:1,scalarCells:n,cellIdentityKeys:n+1,memberMaps:layout===lazy?1:n+1,bucketKeys:n,bucketLists:n,incidenceSlots:n,incidenceIds:n,incidenceTargetRefs:n,overlayRecords:0,overlayKeys:0,overlayOwnerRefs:0,overlayLabels:0,overlayTargetRefs:0,rootRefs:1,usedN:n+1,usedP:n,allocatorCounters:2,allocatorPrefixes:2,profileFlag:1};
}
export function summarize(rows){
 const p=plan();assert.equal(rows.length,p.length);
 for(const [i,r] of rows.entries()){
  const {profile,n,rep,layout}=p[i];assert.deepEqual([r.profile,r.n,r.rep,r.layout],[profile,n,rep,layout]);
  assert.ok(finite(r.initMs)&&r.initMs>=0&&finite(r.peakRSSKiB)&&r.peakRSSKiB>0&&finite(r.initial.ms)&&r.initial.ms>=0);
  for(const phase of ["retained","afterObservation","afterOps"])for(const k of ["heapUsed","external","arrayBuffers","rss"]){
   assert.ok(finite(r[phase].absolute[k])&&finite(r[phase].delta[k]));
   assert.equal(r[phase].absolute[k]-r.baseline[k],r[phase].delta[k]);
  }
  assert.match(r.initial.digest,/^[0-9a-f]{64}$/);assert.deepEqual(r.initial.counts,counts(n,layout));
  for(const x of Object.values(r.initial.codecs))assert.ok(finite(x)&&x>=0);
  if(n<=1000){
   assert.equal(r.ops?.rollbackExact,true);assert.match(r.ops.afterDigest,/^[0-9a-f]{64}$/);
   assert.deepEqual(r.ops.counts,counts(n,layout));
   for(const k of ["rebindMs","rejectMs","postRejectObservationMs"])assert.ok(finite(r.ops[k])&&r.ops[k]>=0);
  }else assert.equal(r.ops,null);
 }
 const result=[];
 for(const n of [100,1000,10000]){
  const ns=rows.filter(r=>r.n===n);
  assert.equal(new Set(ns.map(r=>r.initial.digest)).size,1);
  assert.equal(new Set(ns.map(r=>r.initial.codecs.jsonBytes)).size,1);
  if(n<=1000)assert.equal(new Set(ns.map(r=>r.ops.afterDigest)).size,1);
 }
 for(const profile of ["aggregate","hybrid"])for(const n of [100,1000,10000]){
  const group=rows.filter(r=>r.profile===profile&&r.n===n);
  const by=layout=>group.filter(r=>r.layout===layout);
  const summarizeLayout=layout=>{
   const a=by(layout),take=fn=>stats(a.map(fn));
   return {heap:take(r=>r.retained.delta.heapUsed),initMs:take(r=>r.initMs),observeMs:take(r=>r.initial.ms),peakRSSKiB:take(r=>r.peakRSSKiB),
    rss:take(r=>r.retained.delta.rss),external:take(r=>r.retained.delta.external),arrayBuffers:take(r=>r.retained.delta.arrayBuffers),
    maps:a[0].initial.counts.memberMaps,...(n<=1000?{rebindMs:take(r=>r.ops.rebindMs),rejectMs:take(r=>r.ops.rejectMs)}:{})};
  };
  const eager=summarizeLayout("eager"),candidate=summarizeLayout(lazy);
  const saving=eager.heap.median>0?1-candidate.heap.median/eager.heap.median:null;
  const benefit=n===10000&&eager.heap.median>0&&candidate.heap.median<=.9*eager.heap.median&&by(lazy).every(r=>r.retained.delta.heapUsed<eager.heap.median);
  result.push({profile,n,eager,candidate,saving,benefit:n===10000?benefit:null});
 }
 return {groups:result,benefit:result.filter(r=>r.n===10000).every(r=>r.benefit)};
}
function main(){
 if(process.argv[2]==="--cell"){const [profile,n,rep,layout]=process.argv.slice(3);assert.ok(["eager",lazy].includes(layout));console.log(JSON.stringify({...runCell(profile,Number(n),Number(rep),layout==="eager"?undefined:layout),layout}));return;}
 const control=controls(),environment={node:process.version,v8:process.versions.v8,os:platform(),arch:arch(),release:release(),cpu:cpus()[0]?.model,cpus:cpus().length};
 console.log("V5-A CONTROLS",JSON.stringify(control));console.log("V5-A ENV",JSON.stringify(environment));
 const rows=[];
 for(const {profile,n,rep,layout} of plan()){
  const p=spawnSync(process.execPath,["--expose-gc",self,"--cell",profile,String(n),String(rep),layout],{encoding:"utf8",timeout:60000,maxBuffer:2**20});
  if(p.error||p.status!==0)throw Error("CELL_FAILED "+JSON.stringify({profile,n,rep,layout,status:p.status,error:p.error?.code,stderr:p.stderr?.slice(-1000)}));
  const row=JSON.parse(p.stdout);rows.push(row);console.log("V5-A CELL",JSON.stringify(row));
 }
 const summary=summarize(rows);
 for(const row of summary.groups)console.log("V5-A SUMMARY",JSON.stringify(row));
 const out=resolve(process.argv[2]??"v5-a-evidence/measurements.json");mkdirSync(dirname(out),{recursive:true});
 writeFileSync(out,JSON.stringify({environment,control,rows,summary},null,2)+"\n");
 console.log("V5-A COMPLETE",rows.length,summary.groups.length,"BENEFIT",summary.benefit);
}
if(process.argv[1]&&resolve(process.argv[1])===self)main();
