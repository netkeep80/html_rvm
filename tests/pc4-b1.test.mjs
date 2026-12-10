import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {projectPlainJSON} from "../src/mo-json.js";
import {createPC3S3Session,executePC3S4DeadlineCore,snapshotPC2A1Session,PC2_A1_ROOT_SOURCE_SLOT} from "../research/pc2/a1-contextual-json.mjs";
import {executePC3S4Timed,executeC2Timed} from "../research/pc3-s5c1/deadline.mjs";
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

 // I1-A: A0 R2 live C2 admission. Reuse the actual dispatcher and existing
 // exact-session/committed-trace oracle; do not modify any PC4 expectations.
test("I1-A01 C2 role-only and mixed non-controller objects reject at every depth",()=>{
  const forms=[{$obj:7},{$objref:"$rel"},{$sub:0},{$subref:"$rel"},
    {$obj:0,$objref:null},{$obj:7,extra:9}];
  for(const form of forms){
    for(const source of [form,{$rel:[form]}]){
      const r=run(source);
      assert.equal(r.diagnostic,"NO_CONTROLLER",JSON.stringify(source));
      assert.ok(!r.attemptedTrace.some(e=>e.op==="H-route"));
    }
  }
});
test("I1-A02 C2 H branches re-admit nested objects; exact keys differ from path prefixes",()=>{
  const r=run({$rel:{"$rel/out":{$obj:7}}});
  assert.equal(r.diagnostic,"NO_CONTROLLER");
  const valid=run({$rel:{"$rel/out":7}});
  assert.equal(valid.diagnostic,null);
  assert.deepEqual(valid.result,{out:7});
});
test("I1-A03 malformed reference takes precedence over entity/H dispatch",()=>{
  for(const term of [{$ref:"missing/global",$rel:null},{$ref:null}]){
    const r=run({$rel:[term]});
    assert.equal(r.diagnostic,"MALFORMED_REFERENCE");
    assert.ok(!r.attemptedTrace.some(e=>e.op==="exec-ref"||e.op==="host.load"));
  }
});
test("I1-A04 DATA and an unchosen branch are not globally EXEC-classified",()=>{
  const literal={$ref:"missing/global",$obj:1,$objref:null,$rel:null,$relref:null,$sub:1,$subref:null};
  const source={$obj:literal,$rel:"="};
  const r=run(source);
  assert.equal(r.diagnostic,null);
  assert.deepEqual(r.result,literal);
  assert.deepEqual(sourceValue(r.session),source);
  const skipped=run({$obj:false,$rel:"then",$sub:{$obj:7}});
  assert.equal(skipped.diagnostic,null);
  assert.equal(skipped.result,null);
});
test("I1-A05 a dynamically replaced model is admitted at invocation, late refusal rolls back",()=>{
  const source={func:{$rel:7},$rel:[
    {$obj:{$obj:9},$rel:"=",$subref:"$ent/func"},
    {$ref:"$ent/func"}
  ]};
  const r=run(source);
  assert.equal(r.diagnostic,"NO_CONTROLLER");
  assert.ok(r.attemptedTrace.some(e=>e.op==="copy"&&e.status==="OK"));
  assert.ok(r.attemptedTrace.some(e=>e.op==="exec-ref"&&e.address==="$ent/func"));
  assert.deepEqual(sourceValue(r.session),source);
});
test("I1-A06 root H creates a sibling root without a synthetic parent",()=>{
  const r=run({"$rel/out":7});
  assert.equal(r.diagnostic,null);
  assert.deepEqual(r.result,{out:7});
  const h=r.committedTrace.find(e=>e.op==="H-route");
  assert.ok(h);
  assert.equal(h.parent,null);
  assert.equal(r.session.state.frames.size,1);
  assert.equal(r.session.state.frames.get(r.hostFrame).parent,null);
});
test("I1-A07 actual deadline worker preserves host session on nested C2 rejection",async()=>{
  const input=createPC3S3Session({$rel:[{$sub:0}]});
  const before=snapshotPC2A1Session(input);
  const r=await executePC3S4Timed(input,{...opts,maxTimeMs:10000});
  assert.equal(r.diagnostic,"NO_CONTROLLER");
  assert.strictEqual(r.session,input);
  assert.equal(snapshotPC2A1Session(input),before);
  assert.deepEqual(r.committedTrace,[]);
});

test("I1-B01 raw source and raw registry reject duplicate decoded keys before execution",()=>{
  for(const raw of ['{"$rel":1,"$rel":2}','{"$rel":1,"\\u0024rel":2}','{"$obj":{"a":1,"a":2},"$rel":"="}']){
    assert.throws(()=>createPC3S3Session(raw,{rawSource:true}),/Duplicate source key/);
    assert.throws(()=>createPC3S3Session(null,{rawRegistry:{x:raw}}),/Duplicate source key/);
  }
  const r=run('{"$obj":[{"a":1},{"a":2}],"$rel":"="}',opts,{rawSource:true});
  assert.equal(r.diagnostic,null);
  assert.deepEqual(r.result,[{a:1},{a:2}]);
});
test("I1-B02 fixed deadline entry keeps C2 DATA and numeric M",async()=>{
  const input=createPC3S3Session('{"$obj":{"$ref":"unloaded/path","x":7.0},"$rel":"="}',{rawSource:true});
  const before=snapshotPC2A1Session(input);
  const r=await executeC2Timed(input,{maxTimeMs:10000});
  assert.equal(r.diagnostic,null);
  assert.deepEqual(r.result,{$ref:"unloaded/path",x:7});
  const [,p]=member(r.session,r.session.state.mo.relations.get(r.resultSlot.id).target,"x");
  assert.equal(r.session.numericTags.get(p.target.id),"float");
  assert.equal(snapshotPC2A1Session(input),before);
});
test("I1-B03 fixed entry rejects nested role-only without fallback; invalid deadline is atomic",async()=>{
  const input=createPC3S3Session({$rel:[{$obj:7}]});
  const before=snapshotPC2A1Session(input);
  for(const [options,diagnostic] of [[{maxTimeMs:10000,pc4Profile:"obj-role-v1"},"NO_CONTROLLER"],[{maxTimeMs:0},"INVALID_EXECUTION_DEADLINE"]]){
    const r=await executeC2Timed(input,options);
    assert.equal(r.diagnostic,diagnostic);
    assert.strictEqual(r.session,input);
    assert.deepEqual(r.committedTrace,[]);
    assert.equal(snapshotPC2A1Session(input),before);
  }
});
