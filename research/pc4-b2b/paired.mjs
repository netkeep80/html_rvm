import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {createPC3S3Session,executePC3S4DeadlineCore,snapshotPC2A1Session} from "../pc2/a1-contextual-json.mjs";
import {executePC3S4Timed} from "../pc3-s5c1/deadline.mjs";
export const manifest=JSON.parse(readFileSync(new URL("./manifest.json",import.meta.url),"utf8"));
export const textProfile="exceptions-output-text";
export const profile=manifest.profile;
export function blob(raw){
 const b=Buffer.from(raw);return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
}
export function readPinned(path,sha){
 const raw=readFileSync(path);assert.equal(blob(raw),sha);return raw.toString("utf8");
}
export function sites(value,path=[],out=[]){
 if(Array.isArray(value))value.forEach((v,i)=>sites(v,[...path,i],out));
 else if(value!==null&&typeof value==="object"){
  for(const [k,v] of Object.entries(value)){
   if(["$obj","$rel","$sub"].includes(k)&&Object.hasOwn(value,"$rel")&&v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===1&&typeof v.$ref==="string")out.push([path,k,v.$ref]);
   else sites(v,[...path,k],out);
  }
 }
 return out;
}
const sortSites=x=>x.map(v=>JSON.stringify(v)).sort();
export function migrate(source,declared){
 assert.deepEqual(sortSites(sites(source)),sortSites(declared));
 const next=structuredClone(source);
 for(const [p,k,a] of declared){
  const at=p.reduce((v,k)=>v[k],next);
  assert.deepEqual(at[k],{$ref:a});assert.ok(!Object.hasOwn(at,k+"ref"));
  at[k+"ref"]=a;delete at[k];
 }
 const inverse=structuredClone(next);
 for(const [p,k,a] of [...declared].reverse()){
  const at=p.reduce((v,k)=>v[k],inverse);assert.equal(at[k+"ref"],a);assert.ok(!Object.hasOwn(at,k));
  at[k]={$ref:a};delete at[k+"ref"];
 }
 assert.deepEqual(inverse,source);return next;
}
export function fixtureSource(f){
 const declared=manifest.sites[f.id]??[];
 if(f.rawSource!==undefined){assert.deepEqual(declared,[]);assert.deepEqual(sites(JSON.parse(f.rawSource)),[]);return [f.rawSource,f.rawSource];}
 return [f.source,migrate(f.source,declared)];
}
const ordered=x=>[...x].sort(([a],[b])=>a<b?-1:a>b?1:0);
export const prints=t=>t.filter(e=>e.op==="host.print").map(e=>e.value);
function effects(t){
 return t.filter(e=>["host.print","host.load","host.add","user.throw"].includes(e.op)).map(e=>({op:e.op,name:e.name,status:e.status,diagnostic:e.diagnostic,value:e.value,tags:e.tags===undefined?undefined:ordered(e.tags)}));
}
function resultStructure(r){
 const s=r.session,m=s.state.mo,byOwner=new Map(),seen=new Map(),tags=[],aliases=[];
 if(r.diagnostic)return {tags,aliases};
 for(const p of m.relations.values())if(p.owner.sort==="N"&&["key","index"].includes(p.label.kind)){
  let list=byOwner.get(p.owner.id);if(!list)byOwner.set(p.owner.id,list=[]);list.push(p);
 }
 function visit(ep,path){
  assert.equal(ep.sort,"N");const n=m.nodes.get(ep.id);assert.ok(n);
  if(n.kind==="number"){const tag=s.numericTags.get(ep.id);assert.ok(tag);tags.push([JSON.stringify(path),tag]);}
  if(n.kind==="object"||n.kind==="array"){
   const prior=seen.get(ep.id);aliases.push([path,prior??path]);if(prior===undefined)seen.set(ep.id,path);
   const children=(byOwner.get(ep.id)??[]).sort((a,b)=>a.label.value<b.label.value?-1:a.label.value>b.label.value?1:0);
   for(const p of children)visit(p.target,[...path,p.label.value]);
  }
 }
 visit(m.relations.get(r.resultSlot.id).target,[]);
 return {tags,aliases};
}
function checked(input,before,r){
 assert.equal(snapshotPC2A1Session(input),before);
 if(r.diagnostic!==null){assert.strictEqual(r.session,input);assert.deepEqual(r.committedTrace,[]);}
 else {assert.equal(r.session.state.frames.size,1);assert.deepEqual(r.attemptedTrace,r.committedTrace);}
 if(r.backendAccounting){
  assert.equal(r.backendAccounting.beforeCommit.openSavepoints,0);
  assert.equal(r.backendAccounting.beforeCommit.mo.openSavepoints,0);
 }
 return r;
}
export function run(source,opts,init={}){
 const input=createPC3S3Session(source,init),before=snapshotPC2A1Session(input);
 return checked(input,before,executePC3S4DeadlineCore(input,opts));
}
export async function worker(source,opts,init={}){
 const input=createPC3S3Session(source,init),before=snapshotPC2A1Session(input);
 return checked(input,before,await executePC3S4Timed(input,{...opts,maxTimeMs:10000}));
}
export function compare(a,b){
 assert.equal(b.diagnostic,a.diagnostic);assert.deepEqual(b.result,a.result);
 assert.deepEqual(resultStructure(b),resultStructure(a));
 assert.deepEqual(b.session.registry,a.session.registry);
 assert.deepEqual(b.session.host,a.session.host);
 assert.deepEqual([...b.session.namespace.keys()].sort(),[...a.session.namespace.keys()].sort());
 assert.deepEqual(effects(b.attemptedTrace),effects(a.attemptedTrace));
 assert.deepEqual(effects(b.committedTrace),effects(a.committedTrace));
}
export function pair(a,b,opts,init={}){
 const old=run(a,opts,init),next=run(b,{...opts,pc4Profile:profile},init);compare(old,next);return next;
}
export function checkFixture(f,r){
 assert.equal(r.diagnostic,f.diagnostic??null);assert.deepEqual(r.result,f.result??null);
 assert.deepEqual(prints(r.committedTrace),f.prints??[]);
 assert.deepEqual(prints(r.attemptedTrace),f.attemptedPrints??f.prints??[]);
 if(f.registry)assert.deepEqual(Object.fromEntries(r.session.registry),f.registry);
 if(f.registryAdd)assert.deepEqual(r.session.registry.get("pc2-ent-1"),{x:1});
 if(f.tag)assert.equal(r.session.numericTags.get(r.session.state.mo.relations.get(r.resultSlot.id).target.id),f.tag);
}
