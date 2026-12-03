import test from "node:test";
import assert from "node:assert/strict";
import {createPC3S3Session,executePC3S4,snapshotPC2A1Session} from "../research/pc2/a1-contextual-json.mjs";
const ref=$ref=>({$ref}),copy=x=>({$obj:ref(x),$rel:"="});
const nested={"$rel/a":{"$rel/x":1,"$rel/y":2},"$rel/b":{"$rel/x":3,"$rel/y":4}};
const shapeConflict={$rel:[{$obj:{a:{},b:null},$rel:"="},{"$rel/a":{"$rel/k":1},"$rel/b":copy("$$rel/a")}]};
function compare(source,diagnostic){
 const s=createPC3S3Session(source),before=snapshotPC2A1Session(s);
 const a=executePC3S4(s,{entry:"EXEC",backend:"reference"});
 const b=executePC3S4(s,{entry:"EXEC",backend:"indexed"});
 const {backendAccounting,...observed}=b;
 assert.deepEqual(observed,a);assert.equal(b.diagnostic,diagnostic);
 assert.equal(snapshotPC2A1Session(s),before);
 assert.equal(backendAccounting.beforeCommit.openSavepoints,0);
 assert.equal(backendAccounting.beforeCommit.mo.openSavepoints,0);
 if(diagnostic!==null){assert.strictEqual(b.session,s);assert.deepEqual(b.committedTrace,[]);}
 return b;
}
test("S5C3 L01 proof retained across single-H wrapper and nested multi-H",()=>{
 const r=compare({"$rel/tmp":nested},null);
 assert.deepEqual(r.result,{tmp:{a:{x:1,y:2},b:{x:3,y:4}}});
 assert.ok(r.committedTrace.filter(e=>e.op==="H-effect-check").length>=6);
});
test("S5C3 L02 shape conflict still detected after prior nonproof reads",()=>{
 const r=compare(shapeConflict,"H_READ_WRITE_CONFLICT");
 assert.ok(!r.attemptedTrace.some(e=>e.op==="H-effect-check"));
});
test("S5C3 L03 late rollback after nested proof",()=>{
 const r=compare({$rel:[nested,"missing-controller"]},"GLOBAL_NOT_FOUND");
 assert.ok(r.attemptedTrace.some(e=>e.op==="H-effect-check"));
});
