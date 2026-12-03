import test from "node:test";
import assert from "node:assert/strict";
import {manifest,profile,textProfile,readPinned,fixtureSource,pair,run,worker,compare,checkFixture} from "../research/pc4-b2b/paired.mjs";
const [e,t]=Object.entries(manifest.fixtureBlobs).map(([p,sha])=>JSON.parse(readPinned(new URL("../"+p,import.meta.url),sha)));
const ep={s6bProfile:"exceptions-output"},tp={s6bProfile:textProfile};
const all=[...e,...t.text,...t.registry];
assert.equal(all.length,46);assert.equal(Object.values(manifest.sites).flat().length,9);
assert.ok(Object.keys(manifest.sites).every(id=>all.some(f=>f.id===id)));
for(const f of all)test("PC4-B2b "+f.id,()=>{
 const opts=e.includes(f)?ep:tp,[a,b]=fixtureSource(f);
 const r=pair(a,b,opts,{rawSource:!!f.rawSource,registry:f.initialRegistry??{}});
 checkFixture(f,r);
});
test("PC4-B2b C01 profile boundaries",()=>{
 for(const name of ["throw","catch","print","tag","xml"]){
  assert.equal(pair(name,name,{}).diagnostic,"GLOBAL_NOT_FOUND");
  assert.equal(run(name,{pc4Profile:profile,s6bProfile:"invalid"}).diagnostic,"INVALID_S6B_PROFILE");
 }
 for(const name of ["tag","xml"])assert.equal(pair(name,name,ep).diagnostic,"GLOBAL_NOT_FOUND");
});
test("PC4-B2b C02 actual paired workers",async()=>{
 for(const id of ["E05","E15"]){
  const f=e.find(x=>x.id===id),[a,b]=fixtureSource(f);
  const old=await worker(a,ep),next=await worker(b,{...ep,pc4Profile:profile});
  compare(old,next);checkFixture(f,next);
 }
});
const cp=v=>({$obj:v,$rel:"="}),tag=o=>({$obj:o,$rel:"tag",$sub:{"<>":"a"}});
test("PC4-B2b C03 byte bounds",()=>{
 const a=tag(cp("a".repeat(1048576-7)));assert.equal(pair(a,a,tp).result.length,1048576);
 for(const body of ["a".repeat(1048576-6),"é".repeat(524285)]){
  const x=tag(cp(body));assert.equal(pair(x,x,tp).diagnostic,"S6B_TEXT_LIMIT");
 }
});
test("PC4-B2b C04 scratch ownership and alias denial",()=>{
 const old={$obj:[1],$rel:"foreachobj",$sub:tag({$obj:{$ref:"$obj"},$rel:"ALIAS",$sub:{$ref:"$ent/value"}}),value:0};
 const next={$obj:[1],$rel:"foreachobj",$sub:tag({$objref:"$obj",$rel:"ALIAS",$subref:"$ent/value"}),value:0};
 assert.equal(pair(old,next,tp).diagnostic,"ITERATOR_UNPROVEN_EFFECT");
 const [a,b]=fixtureSource(t.text.find(f=>f.id==="T07")),r=pair(a,b,tp);
 const scratch=r.committedTrace.filter(e=>e.op==="s6b-text-scratch");assert.equal(scratch.length,3);
 for(const e of scratch)for(const p of r.session.state.mo.relations.values())if(["key","index"].includes(p.label.kind)){
  assert.ok(p.target.sort!=="P"||p.target.id!==e.id);
  assert.ok(p.owner.sort!=="P"||p.owner.id!==e.id);
  const target=r.session.state.mo.relations.get(e.id).target;
  assert.ok(p.target.sort!==target.sort||p.target.id!==target.id);
 }
});
test("PC4-B2b C05 direct overlap",()=>{
 const x={$rel:"tag",$sub:{"<>":"a"}};assert.equal(pair(x,x,tp).diagnostic,"S6B_TAG_OVERLAP");
});
test("PC4-B2b C06 dynamic overlap",()=>{
 const a={$rel:{"$ent/value":tag({$obj:"mutated",$rel:"=",$sub:{$ref:"$ent/value"}})},value:"seed"};
 const b={$rel:{"$ent/value":tag({$obj:"mutated",$rel:"=",$subref:"$ent/value"})},value:"seed"};
 assert.equal(pair(a,b,tp).diagnostic,"S6B_TAG_OVERLAP");
});
