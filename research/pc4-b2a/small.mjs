import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createPC3S3Session,snapshotPC2A1Session} from "../pc2/a1-contextual-json.mjs";
import {executePC3S4Timed} from "../pc3-s5c1/deadline.mjs";
const [original,candidate]=process.argv.slice(2);
const read=(dir,file)=>readFileSync(join(dir,file),"utf8");
const profile="role-forms-v1";
async function run(dir,file,pc4Profile){
 const input=createPC3S3Session(read(dir,file),{rawSource:true,rawRegistry:{ent1:read(dir,"ent1.json"),ent2:read(dir,"ent2.json")}});
 const before=snapshotPC2A1Session(input);
 const r=await executePC3S4Timed(input,{maxTimeMs:10000,pc4Profile});
 assert.equal(snapshotPC2A1Session(input),before);
 assert.equal(r.diagnostic,null);
 assert.equal(r.session.state.frames.size,1);
 return r;
}
for(const file of ["absolute_addressing.json","relative_addressing.json","where_test.json"]){
 const a=await run(original,file),b=await run(candidate,file,profile);
 const expected=structuredClone(a.result);
 if(file==="absolute_addressing.json"){
   const m=expected.get_ent3_test;
   assert.deepEqual(m.$obj,{$ref:expected.ent3.id});
   assert.deepEqual(m.$sub,{$ref:"$rel/ent3/val"});
   m.$objref=m.$obj.$ref;delete m.$obj;
   m.$subref=m.$sub.$ref;delete m.$sub;
   assert.notDeepEqual(a.result,b.result);
   assert.equal(b.result.get_ent3_test.$objref,b.result.ent3.id);
   const v=b.committedTrace.find(e=>e.op==="resolve"&&e.address===b.result.ent3.id);
   assert.ok(v);assert.ok(b.committedTrace.some(e=>e.op==="V-enter"&&e.O===v.slot));
 }else if(file==="relative_addressing.json")assert.equal(Object.keys(b.result).length,16);
 else assert.deepEqual(b.result,["4"]);
 assert.deepEqual(b.result,expected);
 assert.deepEqual(b.session.registry,a.session.registry);
 assert.deepEqual(b.session.host,a.session.host);
 assert.deepEqual([...b.session.namespace.keys()].sort(),[...a.session.namespace.keys()].sort());
 assert.deepEqual(b.committedTrace.filter(e=>e.op==="host.load").map(e=>[e.name,e.status]),a.committedTrace.filter(e=>e.op==="host.load").map(e=>[e.name,e.status]));
 console.log("PC4-B2a SMALL_NATIVE_PASS",file,file==="absolute_addressing.json"?"DECLARED_GENERATED_SOURCE_MAPPING":"RAW_EXACT");
}
