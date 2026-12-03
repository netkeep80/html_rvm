import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createPC3S3Session,executePC3S4DeadlineCore,snapshotPC2A1Session} from "../research/pc2/a1-contextual-json.mjs";
import {executePC3S4Timed} from "../research/pc3-s5c1/deadline.mjs";
const fixtures=JSON.parse(readFileSync(new URL("../research/pc3-s6b2/fixtures.json",import.meta.url),"utf8"));
const opts={s6bProfile:"exceptions-output-text"},ref=$ref=>({$ref}),cp=v=>({$obj:v,$rel:"="}),tag=o=>({$obj:o,$rel:"tag",$sub:{"<>":"a"}});
function run(source,options=opts,init={}){
 const input=createPC3S3Session(source,init),before=snapshotPC2A1Session(input);
 const r=executePC3S4DeadlineCore(input,options);assert.equal(snapshotPC2A1Session(input),before);
 if(r.diagnostic){assert.strictEqual(r.session,input);assert.deepEqual(r.committedTrace,[]);}else assert.equal(r.session.state.frames.size,1);
 return r;
}
for(const f of [...fixtures.text,...fixtures.registry])test("S6b.2 "+f.id,()=>{
 const r=run(f.rawSource??f.source,opts,{rawSource:!!f.rawSource,registry:f.initialRegistry??{}});
 assert.equal(r.diagnostic,f.diagnostic??null);assert.deepEqual(r.result,f.result??null);
 assert.deepEqual(r.committedTrace.filter(e=>e.op==="host.print").map(e=>e.value),f.prints??[]);
 if(f.registry)assert.deepEqual(Object.fromEntries(r.session.registry),f.registry);
});
test("S6b.2 C01 default and prior opt-in unchanged",()=>{
 for(const n of ["tag","xml"]){assert.equal(run(n,{}).diagnostic,"GLOBAL_NOT_FOUND");assert.equal(run(n,{s6bProfile:"exceptions-output"}).diagnostic,"GLOBAL_NOT_FOUND");}
 assert.equal(run("tag",{s6bProfile:"bad"}).diagnostic,"INVALID_S6B_PROFILE");
});
test("S6b.2 C02 actual isolated worker",async()=>{
 const input=createPC3S3Session(tag(1));const r=await executePC3S4Timed(input,{...opts,maxTimeMs:10000});
 assert.equal(r.diagnostic,null);assert.equal(r.result,"<a>1</a>");
});
test("S6b.2 C03 byte bounds and rollback",()=>{
 assert.equal(run(tag(cp("a".repeat(1048576-7)))).result.length,1048576);
 assert.equal(run(tag(cp("a".repeat(1048576-6)))).diagnostic,"S6B_TEXT_LIMIT");
 assert.equal(run(tag(cp("é".repeat(524285)))).diagnostic,"S6B_TEXT_LIMIT");
});
test("S6b.2 C04 no iterator ALIAS escape or structural scratch reference",()=>{
 const alias={$obj:[1],$rel:"foreachobj",$sub:tag({$obj:ref("$obj"),$rel:"ALIAS",$sub:ref("$ent/value")}),value:0};
 assert.equal(run(alias).diagnostic,"ITERATOR_UNPROVEN_EFFECT");
 const r=run(fixtures.text.find(f=>f.id==="T07").source);
 const scratch=r.committedTrace.filter(e=>e.op==="s6b-text-scratch");assert.equal(scratch.length,3);
 for(const e of scratch)for(const p of r.session.state.mo.relations.values())if(p.label.kind==="key"||p.label.kind==="index"){
  assert.ok(p.target.sort!=="P"||p.target.id!==e.id);
  assert.ok(p.owner.sort!=="P"||p.owner.id!==e.id);
  const target=r.session.state.mo.relations.get(e.id).target;
  assert.ok(p.target.sort!==target.sort||p.target.id!==target.id);
 }
});
test("S6b.2 C05 direct role overlap",()=>assert.equal(run({$rel:"tag",$sub:{"<>":"a"}}).diagnostic,"S6B_TAG_OVERLAP"));
test("S6b.2 C06 body cannot replace outer R",()=>{
 const source={$rel:{"$ent/value":tag({$obj:"mutated",$rel:"=",$sub:ref("$ent/value")})},value:"seed"};
 assert.equal(run(source).diagnostic,"S6B_TAG_OVERLAP");
});
