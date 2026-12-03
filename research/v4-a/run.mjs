import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {cpus,platform,arch,release} from "node:os";
import {writeFileSync,mkdirSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {npProfiles,dProfiles,sparseProfiles,semanticControls,runCell} from "./measure.mjs";
const self=fileURLToPath(import.meta.url);
export function plan(){
 const groups=[[npProfiles,[100,1000,10000]],[dProfiles,[100,1000]],[sparseProfiles,[1000000000]]];
 return groups.flatMap(([ps,ns])=>ps.flatMap(profile=>ns.flatMap(n=>[1,2,3].map(rep=>({profile,n,rep})))));
}
const stats=xs=>{const a=[...xs].sort((a,b)=>a-b);assert.ok(a.every(Number.isFinite));return {min:a[0],median:a[1],max:a[2]};};
const validNumber=x=>typeof x==="number"&&Number.isFinite(x);
export function summarize(rows){
 const p=plan();assert.equal(rows.length,p.length);
 const summary=[];
 for(const [i,row] of rows.entries()){
  const {profile,n,rep}=p[i];assert.deepEqual([row.profile,row.n,row.rep],[profile,n,rep]);
  assert.ok(validNumber(row.initMs)&&row.initMs>=0&&validNumber(row.peakRSSKiB)&&row.peakRSSKiB>0);
  for(const phase of ["retained","afterObservation","afterOps"])for(const k of ["heapUsed","external","arrayBuffers","rss"]){
   assert.ok(validNumber(row[phase].absolute[k])&&validNumber(row[phase].delta[k]));
   assert.equal(row[phase].absolute[k]-row.baseline[k],row[phase].delta[k]);
  }
  for(const v of Object.values(row.initial.codecs))assert.ok(validNumber(v)&&v>=0);
  assert.match(row.initial.digest,/^[0-9a-f]{64}$/);
  if(npProfiles.includes(profile)&&n<=1000)assert.equal(row.ops?.rollbackExact,true);
  else assert.equal(row.ops,null);
 }
 for(const n of [100,1000,10000]){
  const ns=rows.filter(r=>npProfiles.includes(r.profile)&&r.n===n);
  assert.equal(new Set(ns.map(r=>r.initial.digest)).size,1);
  assert.equal(new Set(ns.map(r=>r.initial.codecs.jsonBytes)).size,1);
  if(n<=1000)assert.equal(new Set(ns.map(r=>r.ops.afterDigest)).size,1);
 }
 for(const n of [100,1000])assert.equal(new Set(rows.filter(r=>dProfiles.includes(r.profile)&&r.n===n).map(r=>r.initial.digest)).size,1);
 for(let i=0;i<rows.length;i+=3){
  const a=rows.slice(i,i+3),first=a[0];
  assert.ok(a.every(r=>r.profile===first.profile&&r.n===first.n&&r.initial.digest===first.initial.digest));
  const take=fn=>stats(a.map(fn));
  summary.push({profile:first.profile,n:first.n,initMs:take(r=>r.initMs),heapDelta:take(r=>r.retained.delta.heapUsed),
   externalDelta:take(r=>r.retained.delta.external),arrayBuffersDelta:take(r=>r.retained.delta.arrayBuffers),rssDelta:take(r=>r.retained.delta.rss),
   peakRSSKiB:take(r=>r.peakRSSKiB),observeMs:take(r=>r.initial.ms),
   jsonBytes:first.initial.codecs.jsonBytes,binaryBytes:take(r=>r.initial.codecs.binaryBytes),
   logical:first.initial.logical,...(first.ops?{rebindMs:take(r=>r.ops.rebindMs),rejectMs:take(r=>r.ops.rejectMs),rollbackExact:true}:{})});
 }
 return summary;
}
function main(){
 if(process.argv[2]==="--cell"){const [profile,n,rep]=process.argv.slice(3);console.log(JSON.stringify(runCell(profile,Number(n),Number(rep))));return;}
 const controls=semanticControls(),environment={node:process.version,v8:process.versions.v8,os:platform(),arch:arch(),release:release(),cpu:cpus()[0]?.model,cpus:cpus().length};
 console.log("V4-A CONTROLS",JSON.stringify(controls));console.log("V4-A ENV",JSON.stringify(environment));
 const rows=[];
 for(const {profile,n,rep} of plan()){
  const p=spawnSync(process.execPath,["--expose-gc",self,"--cell",profile,String(n),String(rep)],{encoding:"utf8",timeout:60000,maxBuffer:2**20});
  if(p.error||p.status!==0)throw Error("CELL_FAILED "+JSON.stringify({profile,n,rep,status:p.status,error:p.error?.code,stderr:p.stderr?.slice(-1000)}));
  const row=JSON.parse(p.stdout);rows.push(row);console.log("V4-A CELL",JSON.stringify(row));
 }
 const summary=summarize(rows);
 for(const row of summary)console.log("V4-A SUMMARY",JSON.stringify(row));
 const out=resolve(process.argv[2]??"v4-a-evidence/measurements.json");mkdirSync(dirname(out),{recursive:true});
 writeFileSync(out,JSON.stringify({environment,controls,rows,summary},null,2)+"\n");
 console.log("V4-A COMPLETE",rows.length,summary.length);
}
if(process.argv[1]&&resolve(process.argv[1])===self)main();
