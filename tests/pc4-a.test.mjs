import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {projectPlainJSON} from "../src/mo-json.js";
import {createPC3S3Session,executePC3S4DeadlineCore,snapshotPC2A1Session,PC2_A1_ROOT_SOURCE_SLOT} from "../research/pc2/a1-contextual-json.mjs";
import {executePC3S4Timed} from "../research/pc3-s5c1/deadline.mjs";
const fixtures=JSON.parse(readFileSync(new URL("../research/pc4-a/fixtures.json",import.meta.url),"utf8"));
const opts={pc4Profile:"obj-role-v1"};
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
for(const f of fixtures)test("PC4-A "+f.id,()=>{
  const r=run(f.source);
  assert.equal(r.diagnostic,f.diagnostic??null);assert.deepEqual(r.result,f.result??null);
  if(!f.diagnostic)assert.deepEqual(sourceValue(r.session),f.sourceAfter??f.source);
  if(f.noPreparation)assert.ok(!r.attemptedTrace.some(e=>["resolve","host.load","plan-lvalue","V-enter"].includes(e.op)));
  if(f.lateConflict)assert.ok(r.attemptedTrace.some(e=>e.op==="plan-lvalue"&&e.address==="$ent/func/$objref"));
  if(f.identityAddress){
    const ref=r.committedTrace.find(e=>e.op==="resolve"&&e.address===f.identityAddress);
    const v=r.committedTrace.find(e=>e.op==="V-enter"&&e.E===PC2_A1_ROOT_SOURCE_SLOT);
    assert.ok(ref);assert.equal(v.O,ref.slot);
    let owner=r.session.sourceRoot,id;
    for(const key of f.identityAddress.split("/").slice(1).map(s=>s.replace(/~1/g,"/").replace(/~0/g,"~"))){
      const rel=[...r.session.state.mo.relations].find(([,p])=>p.owner.sort===owner.sort&&p.owner.id===owner.id&&((p.label.kind==="key"&&p.label.value===key)||(p.label.kind==="index"&&String(p.label.value)===key)));
      assert.ok(rel);[id]=rel;owner=rel[1].target;
    }
    assert.equal(ref.slot,id);
  }
  if(f.sameModel){
    const refs=r.committedTrace.filter(e=>e.op==="resolve"&&e.address==="$ent/func");
    assert.equal(refs.length,2);assert.equal(refs[0].slot,refs[1].slot);
    const v=r.committedTrace.filter(e=>e.op==="V-enter"&&e.E===refs[0].slot);
    assert.equal(v.length,2);assert.equal(v[0].sourceController,v[1].sourceController);
    assert.equal(member(r.session,r.session.sourceRoot,"func")[0],refs[0].slot);
  }
  if(f.alias!==undefined){
    const [a,p]=member(r.session,r.session.sourceRoot,"a"),[b,q]=member(r.session,r.session.sourceRoot,"b");
    assert.notEqual(a,b);assert.equal(p.target.id===q.target.id,f.alias);
  }
});
test("PC4-A C01 default PC3 unchanged, C1 literal descriptor",()=>{
  const source={A:7,$obj:{$ref:"$ent/A"},$rel:"="};
  assert.equal(run(source,{}).result,7);
  assert.deepEqual(run(source).result,{$ref:"$ent/A"});
});
test("PC4-A C02 unknown profile refused",()=>assert.equal(run(null,{pc4Profile:"bad"}).diagnostic,"INVALID_PC4_PROFILE"));
test("PC4-A C03 actual isolated worker and rollback",async()=>{
  for(const [source,expected,diagnostic] of [[{A:7,$objref:"$ent/A",$rel:"="},7,null],[{$obj:1,$objref:null,$rel:"="},null,"PC4_OBJ_ROLE_CONFLICT"]]){
    const input=createPC3S3Session(source),before=snapshotPC2A1Session(input);
    const r=await executePC3S4Timed(input,{...opts,maxTimeMs:10000});
    assert.equal(r.diagnostic,diagnostic);assert.deepEqual(r.result,expected);
    assert.equal(snapshotPC2A1Session(input),before);
    if(diagnostic){assert.strictEqual(r.session,input);assert.deepEqual(r.committedTrace,[]);}
  }
});
test("PC4-A C04 canonical source reimport and paired local byte accounting",()=>{
  for(const id of ["A01","A02","A03","A04","A05","A06","A07","A08","A29"]){
    const f=fixtures.find(x=>x.id===id),first=run(f.source);
    const projected=sourceValue(first.session),second=run(projected);
    assert.equal(second.diagnostic,null);assert.deepEqual(second.result,first.result);
    assert.deepEqual(sourceValue(second.session),projected);
    if(f.legacy){
      const old=run(f.legacy,{});assert.equal(old.diagnostic,null);assert.deepEqual(old.result,first.result);
      const oldBytes=Buffer.byteLength(JSON.stringify(f.legacy)),newBytes=Buffer.byteLength(JSON.stringify(f.source));
      assert.ok(newBytes<oldBytes);
      console.log("PC4-A LOCAL_BYTES",id,oldBytes,newBytes);
    }
  }
});
test("PC4-A C05 lexical floating type preserved by Oref/COPY",()=>{
  const r=run('{"A":7.0,"$objref":"$ent/A","$rel":"="}',opts,{rawSource:true});
  assert.equal(r.diagnostic,null);assert.equal(r.result,7);
  const value=r.session.state.mo.relations.get(r.resultSlot.id).target;
  assert.equal(r.session.numericTags.get(value.id),"float");
});
