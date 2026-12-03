// Isolated native physical measurements. No candidate executes through G.
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {serialize,deserialize} from "node:v8";
import {createHash} from "node:crypto";
import {losslessMOObject,deserializeLosslessMO,executeMO,executeMOAtomically,beginMOTransaction} from "../../src/mo-core.js";
import {projectPlainJSONIndexed} from "../../src/mo-json.js";
import {initialize} from "../pj-x2a/carrier.mjs";
import {main} from "../pj-x2a/fixtures.mjs";
import {runOracle} from "../pj-x2a/oracle.mjs";
import {checkAccounting} from "../pj-x2a/compare.mjs";
import {encode as encodeD,observe as observeD} from "../pj-x2c/account.mjs";
import {SparseCarrier,encode as encodeSparse,decode as decodeSparse} from "../pj-x2b/sparse.mjs";

export const npProfiles=["reference","indexed","aggregate","hybrid"];
export const dProfiles=["D-explicit","D-virtual"];
export const sparseProfiles=["sparse-S0","sparse-S1"];
const id=(prefix,i)=>prefix+String(i).padStart(5,"0");
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const ep=(sort,id)=>({sort,id});
const timed=fn=>{const t=performance.now(),value=fn();return {value,ms:performance.now()-t};};
const assertOutcome=(out,status,diagnostic=null)=>{
 assert.equal(out.status,status);assert.equal(out.diagnostic,diagnostic);
};

export function semanticControls(){
 const ids=["A01","A03","A04","A03b","A07"];
 const receipts=[];
 for(const profile of ["aggregate","hybrid"]){
  const hybrid=profile==="hybrid";let matched=0,excluded=0;
  for(const name of ids){
   const f=main.find(x=>x.id===name);assert.ok(f);
   if(!hybrid&&f.group!=="ET"){excluded+=f.steps.length;continue;}
   const expected=runOracle(f),c=initialize(structuredClone(f),hybrid);
   assert.deepEqual(c.observe(),expected.initial);
   assert.ok(checkAccounting(c.observe(),c.count()).pass);
   for(const [i,step] of f.steps.entries()){
    const e=expected.ledger[i];assert.deepEqual(c.observe(),e.before);
    assert.deepEqual(c.step(structuredClone(step)),e.transition);
    assert.deepEqual(c.observe(),e.after);
    assert.ok(checkAccounting(c.observe(),c.count()).pass);matched++;
   }
  }
  assert.equal(matched,hybrid?22:6);assert.equal(excluded,hybrid?0:16);
  receipts.push({profile,matched,excluded});
 }
 return receipts;
}

export function dense(n){
 const nodes=[{id:"a",kind:"array",payload:null}],relations=[];
 for(let i=0;i<n;i++){
  const v=id("v",i);nodes.push({id:v,kind:"number",payload:i%2});
  relations.push({id:id("p",i),owner:["N","a"],label:{kind:"index",value:i},bound:true,target:["N",v]});
 }
 return {$mo:"np-state/1",nodes,relations,roots:[["N","a"]],used:{N:nodes.map(x=>x.id),P:relations.map(x=>x.id)}};
}
const values=n=>Array.from({length:n},(_,i)=>i%2);
const rebind={op:"rebindRelation",id:id("p",0),target:ep("N",id("v",1))};
const rejectBatch=[{op:"setNode",id:id("v",1),kind:"number",payload:7},{op:"rebindRelation",id:"missing",target:ep("N",id("v",1))}];
function observeNP(state){
 return {G:losslessMOObject(state),V:[{status:"OK",value:projectPlainJSONIndexed(state,state.roots[0])}]};
}
function reference(state){
 return {observe:()=>observeNP(state),count:()=>({N:state.nodes.size,P:state.relations.size,usedN:state.used.N.size,usedP:state.used.P.size,roots:state.roots.length}),
  apply(a){const t=executeMO(state,a);state=t.state;return t.outcome;},
  batch(a){const t=executeMOAtomically(state,a);state=t.state;return t.outcome;}};
}
function indexed(state){
 const t=beginMOTransaction(state);t.prepareJSONAdmission();
 return {observe:()=>observeNP(t.snapshot()),count:()=>t.accounting(),
  apply(a){const r=t.apply(a);assert.equal(r.admission,"ADMITTED");return r.outcome;},
  batch(a){const r=t.applyBatch(a);assert.equal(r.admission,"ADMITTED");return r.outcome;}};
}
function makeNP(profile,n,layout){
 assert.ok(layout===undefined||["aggregate","hybrid"].includes(profile));
 if(profile==="reference")return reference(deserializeLosslessMO(dense(n)));
 if(profile==="indexed")return indexed(deserializeLosslessMO(dense(n)));
 assert.ok(["aggregate","hybrid"].includes(profile));
 const c=initialize({state:dense(n)},profile==="hybrid",layout);
 return {observe:c.observe,count:c.count,apply:a=>c.step({api:"core",action:a}).outcome,
  batch:a=>c.step({api:"atomic",action:a}).outcome};
}
function makeD(profile,n){
 return encodeD(values(n),Array.from({length:n},(_,i)=>"o"+i),"I",3,profile==="D-explicit"?"explicit":"virtual");
}
function makeSparse(profile,n){
 const s=new SparseCarrier("A",profile.slice(7),n);
 assert.equal(s.bind(0,null),"o1");assert.equal(s.bind(n-1,7),"o2");return s;
}
function make(profile,n,layout){
 if(npProfiles.includes(profile))return makeNP(profile,n,layout);
 if(dProfiles.includes(profile))return makeD(profile,n);
 assert.ok(sparseProfiles.includes(profile));return makeSparse(profile,n);
}
function codecs(value,ownDecoder){
 const j=timed(()=>JSON.stringify(value)),jd=timed(()=>JSON.parse(j.value));
 assert.deepEqual(jd.value,value);
 if(ownDecoder)ownDecoder(j.value);
 const b=timed(()=>serialize(value)),bd=timed(()=>deserialize(b.value));
 assert.deepEqual(bd.value,value);
 return {jsonBytes:Buffer.byteLength(j.value),binaryBytes:b.value.byteLength,
  jsonEncodeMs:j.ms,jsonDecodeMs:jd.ms,binaryEncodeMs:b.ms,binaryDecodeMs:bd.ms};
}
function npObservation(c,n,after=false){
 const t=timed(()=>c.observe()),expected=dense(n),v=values(n);
 if(after){expected.relations[0].target=["N",id("v",1)];v[0]=1;}
 assert.deepEqual(t.value.G,expected);assert.deepEqual(t.value.V,[{status:"OK",value:v}]);
 return {ms:t.ms,digest:hash(t.value.G),codecs:codecs(t.value.G),plainVBytes:Buffer.byteLength(JSON.stringify(v)),
  counts:c.count(),logical:{N:n+1,P:n,usedN:n+1,usedP:n,canonicalU:"UNKNOWN"}};
}
function dObservation(c,n){
 const t=timed(()=>observeD(c)),o=t.value,ids=Array.from({length:n},(_,i)=>"o"+i);
 assert.deepEqual(o.values,values(n));assert.deepEqual(o.ids,ids);assert.deepEqual(o.used,[...ids].sort());assert.deepEqual(o.ref,[]);
 assert.equal(o.roles.length,3*n);assert.equal(o.raw.length,6*n);
 assert.equal(o.physical.length,c.profile==="explicit"?6*n:0);
 assert.equal(o.Pmat,1+(c.profile==="explicit"?8:2)*n);
 const fields=["values","ids","ref","used","roles","raw","atoms"];
 return {ms:t.ms,digest:hash(Object.fromEntries(fields.map(k=>[k,o[k]]))),codecs:codecs(c),
  counts:o.rows,logical:{roles:o.roles.length,rawD:o.raw.length,atoms:o.atoms.length,materializedD:o.physical.length,virtualD:o.raw.length-o.physical.length,Pmat:o.Pmat,totalU:o.totalU}};
}
function sparseObservation(c,n){
 const t=timed(()=>{
  assert.deepEqual(c.query(0),["BOUND_NULL"]);assert.deepEqual(c.query(1),["ABSENT"]);
  assert.deepEqual(c.query(n-1),["BOUND",7]);assert.deepEqual(c.query(n),["OOB"]);
  assert.throws(()=>c.strictV(),/SPARSE_OR_UNBOUND/);return c.metrics();
 });
 const m=t.value;
 assert.deepEqual(m,{L:2,Cdom:n,Cacq:0,refs:0,used:2,serial:2,Pmat:5});
 const raw=encodeSparse(c),v=JSON.parse(raw);
 return {ms:t.ms,digest:hash(v),codecs:codecs(v,s=>assert.equal(encodeSparse(decodeSparse(s)),raw)),counts:m,logical:m};
}
function observe(c,profile,n,after=false){
 if(npProfiles.includes(profile))return npObservation(c,n,after);
 if(dProfiles.includes(profile))return dObservation(c,n);
 return sparseObservation(c,n);
}
function operations(c,n){
 const a=timed(()=>c.apply(rebind));assertOutcome(a.value,"OK");
 const after=npObservation(c,n,true);
 const b=timed(()=>c.batch(rejectBatch));assertOutcome(b.value,"REJECT","MISSING_RELATION");
 const t=timed(()=>c.observe()),expected=dense(n);expected.relations[0].target=["N",id("v",1)];
 assert.deepEqual(t.value.G,expected);const v=values(n);v[0]=1;
 assert.deepEqual(t.value.V,[{status:"OK",value:v}]);assert.equal(hash(t.value.G),after.digest);
 return {rebindMs:a.ms,rejectMs:b.ms,postRejectObservationMs:t.ms,afterDigest:after.digest,rollbackExact:true,counts:c.count()};
}
function sample(baseline){
 global.gc();global.gc();
 const m=process.memoryUsage(),absolute=Object.fromEntries(["heapUsed","external","arrayBuffers","rss"].map(k=>[k,m[k]]));
 return {absolute,delta:baseline?Object.fromEntries(Object.keys(absolute).map(k=>[k,absolute[k]-baseline[k]])):null};
}
function warm(profile,layout){
 const c=make(profile,8,layout);observe(c,profile,8);
 if(npProfiles.includes(profile))operations(c,8);
}
export function runCell(profile,n,rep,layout){
 assert.ok(global.gc,"run with --expose-gc");warm(profile,layout);
 const baseline=sample().absolute;
 const init=timed(()=>make(profile,n,layout)),c=init.value;
 const retained=sample(baseline),initial=observe(c,profile,n),afterObservation=sample(baseline);
 const ops=npProfiles.includes(profile)&&n<=1000?operations(c,n):null;
 const afterOps=sample(baseline);
 // Keep live carrier observable through the final sample; no raw snapshots retained in receipt.
 assert.deepEqual(c.count?.()??initial.counts,ops?.counts??(npProfiles.includes(profile)?c.count():initial.counts));
 return {profile,n,rep,initMs:init.ms,baseline,retained,afterObservation,afterOps,initial,ops,peakRSSKiB:process.resourceUsage().maxRSS};
}
