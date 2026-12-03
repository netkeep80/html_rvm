import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {projectPlainJSON} from "../src/mo-json.js";
import {createPC3S3Session,executePC3S4DeadlineCore,snapshotPC2A1Session,PC2_A1_ROOT_SOURCE_SLOT} from "../research/pc2/a1-contextual-json.mjs";
import {executePC3S4Timed} from "../research/pc3-s5c1/deadline.mjs";
const fixtures=JSON.parse(readFileSync(new URL("../research/pc4-b1/fixtures.json",import.meta.url),"utf8"));
const prior=JSON.parse(readFileSync(new URL("../research/pc4-a/fixtures.json",import.meta.url),"utf8"));
const opts={pc4Profile:"role-forms-v1"};
const sourceValue=s=>projectPlainJSON(s.state.mo,s.sourceRoot);
function member(s,owner,key){
  const entries=[...s.state.mo.relations].filter(([,p])=>p.owner.sort===owner.sort&&p.owner.id===owner.id&&p.label.kind==="key"&&p.label.value===key);
  assert.equal(entries.length,1);return entries[0];
}
function run(source,options=opts,init={}){
  const input=createPC3S3Session(source,init),before=snapshotPC2A1Session(input);
  const r=executePC3S4DeadlineCore(input,options);
  assert.equal(snapshotPC2A1Session(input),before);
  if(r.diagnostic){assert.strictEqual(r.session,input);assert.deepEqual(r.committedTrace,[]);}
  else assert.equal(r.session.state.frames.size,1);
  return r;
}
for(const f of fixtures)test("PC4-B1 "+f.id,()=>{
  const r=run(f.source);
  assert.equal(r.diagnostic,f.diagnostic??null);assert.deepEqual(r.result,f.result??null);
  if(!f.diagnostic)assert.deepEqual(sourceValue(r.session),f.sourceAfter??f.source);
  if(f.noPreparation)assert.ok(!r.attemptedTrace.some(e=>["resolve","host.load","plan-lvalue","V-enter"].includes(e.op)));
  if(f.lateConflict)assert.ok(r.attemptedTrace.some(e=>e.op==="plan-lvalue"&&/\/func\/\$(relref|subref)$/.test(e.address)));
  if(f.controllerAddress){
    const ref=r.committedTrace.find(e=>e.op==="resolve"&&e.address===f.controllerAddress);
    assert.ok(ref);
    const v=r.committedTrace.find(e=>e.op==="V-enter"&&(f.caller?e.from===ref.frame&&e.preparedController===ref.slot:e.to===ref.frame));
    assert.ok(v);
    if(f.caller)assert.notEqual(v.sourceController,v.preparedController);
    else assert.equal(v.sourceController,v.preparedController);
  }
  if(f.subjectAddress){
    const p=r.committedTrace.find(e=>e.op==="plan-lvalue"&&e.address===f.subjectAddress);
    assert.ok(p);assert.ok(r.committedTrace.some(e=>e.op==="V-enter"&&e.S===p.slot));
  }
  if(f.localS){const [id]=member(r.session,r.session.sourceRoot,"$sub");assert.ok(r.committedTrace.some(e=>e.op==="V-enter"&&e.S===id));}
  if(f.sameModel){
    const refs=r.committedTrace.filter(e=>e.op==="resolve"&&e.address==="$ent/func");
    assert.equal(refs.length,2);assert.equal(refs[0].slot,refs[1].slot);
    const v=r.committedTrace.filter(e=>e.op==="V-enter"&&e.E===refs[0].slot);
    assert.equal(v.length,2);assert.equal(v[0].sourceController,v[1].sourceController);
    assert.equal(member(r.session,r.session.sourceRoot,"func")[0],refs[0].slot);
  }
  if(f.alias){const [a,p]=member(r.session,r.session.sourceRoot,"A"),[b,q]=member(r.session,r.session.sourceRoot,"B");assert.notEqual(a,b);assert.equal(p.target.id,q.target.id);}
});
test("PC4-B1 C01 C0/C1 retain wrapped controller and subject",()=>{
 const source={body:11,$rel:[{body:22,$rel:{$ref:"$ent/body"}}]};
 for(const p of [{},{pc4Profile:"obj-role-v1"}]){
   assert.equal(run(source,p).result,11);
   const v=run({A:0,$obj:7,$rel:"=",$sub:{$ref:"$ent/A"}},p);
   assert.equal(v.diagnostic,null);assert.equal(sourceValue(v.session).A,7);
 }
 assert.equal(run(source).result,22);
});
test("PC4-B1 C02 unknown profile refused",()=>assert.equal(run(null,{pc4Profile:"bad"}).diagnostic,"INVALID_PC4_PROFILE"));
test("PC4-B1 C03 actual worker success and rollback",async()=>{
 for(const id of ["B39","B20"]){
   const f=fixtures.find(x=>x.id===id),input=createPC3S3Session(f.source),before=snapshotPC2A1Session(input);
   const r=await executePC3S4Timed(input,{...opts,maxTimeMs:10000});
   assert.equal(r.diagnostic,f.diagnostic??null);assert.deepEqual(r.result,f.result??null);
   assert.equal(snapshotPC2A1Session(input),before);
   if(r.diagnostic){assert.strictEqual(r.session,input);assert.deepEqual(r.committedTrace,[]);}
 }
});
// Only the fixture-authored explicit S descriptors in admitted entities are
// migrated. No runtime lowering, no conversion of literal O data.
function migrateA(x){
 if(x===null||typeof x!=="object")return x;
 if(Array.isArray(x))return x.map(migrateA);
 const y={};
 for(const [k,v] of Object.entries(x)){
   if(k==="$sub"&&Object.hasOwn(x,"$rel")&&v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===1&&typeof v.$ref==="string")y.$subref=v.$ref;
   else y[k]=k==="$obj"?v:migrateA(v);
 }
 return y;
}
test("PC4-B1 C04 all 29 accepted A fixtures in unified C2",()=>{
 for(const f of prior){const r=run(migrateA(f.source));assert.equal(r.diagnostic,f.diagnostic??null,f.id);assert.deepEqual(r.result,f.result??null,f.id);}
});
test("PC4-B1 C05 typed float and canonical reimport",()=>{
 const x=run('{"A":7.0,"k":"=","$objref":"$ent/A","$relref":"$ent/k","$subref":"$rel/out"}',opts,{rawSource:true});
 assert.equal(x.diagnostic,null);assert.deepEqual(x.result,{out:7});
 const [,p]=member(x.session,x.session.state.mo.relations.get(x.resultSlot.id).target,"out");assert.equal(x.session.numericTags.get(p.target.id),"float");
 const f=fixtures.find(x=>x.id==="B39"),r=run(f.source),again=run(sourceValue(r.session));
 assert.equal(again.diagnostic,null);assert.deepEqual(again.result,r.result);assert.deepEqual(sourceValue(again.session),sourceValue(r.session));
});
test("PC4-B1 C06 paired local compactness all roles",()=>{
 const old={A:7,k:"=",$obj:{$ref:"$ent/A"},$rel:{$ref:"$ent/k"},$sub:{$ref:"$rel/out"}};
 const next=fixtures.find(x=>x.id==="B39").source,a=run(old,{}),b=run(next);
 assert.equal(a.diagnostic,null);assert.equal(b.diagnostic,null);assert.deepEqual(a.result,b.result);
 const x=Buffer.byteLength(JSON.stringify(old)),y=Buffer.byteLength(JSON.stringify(next));assert.equal(x-y,18);console.log("PC4-B1 LOCAL_BYTES",x,y);
});
