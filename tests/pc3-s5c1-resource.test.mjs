import test from "node:test";
import assert from "node:assert/strict";
import {createPC3S3Session,executePC3S4,snapshotPC2A1Session} from "../research/pc2/a1-contextual-json.mjs";
const make=source=>createPC3S3Session(source);
const exec=(s,resourceProfile,backend="indexed")=>executePC3S4(s,{entry:"EXEC",backend,resourceProfile});
const acc=r=>r.attemptedTrace.findLast(e=>e.op==="execution-accounting");
const stripped=r=>{const {backendAccounting,...v}=r;return {...v,attemptedTrace:v.attemptedTrace.map(e=>e.op==="execution-accounting"?{...e,fuelLimit:0,materializationLimit:0}:e),committedTrace:v.committedTrace.map(e=>e.op==="execution-accounting"?{...e,fuelLimit:0,materializationLimit:0}:e)};};
function rollback(s,r,d){
 assert.equal(r.diagnostic,d);assert.strictEqual(r.session,s);assert.deepEqual(r.committedTrace,[]);
 assert.equal(r.backendAccounting.beforeCommit.openSavepoints,0);assert.equal(r.backendAccounting.beforeCommit.mo.openSavepoints,0);
}
test("S5C R01 default limits and explicit identical budget",()=>{
 const s=make({"$rel/a":1,"$rel/b":2});
 const a=exec(s),b=exec(s,{fuel:512,materialization:4096});
 assert.equal(a.diagnostic,null);assert.deepEqual(a,b);assert.equal(acc(a).fuelLimit,512);assert.equal(acc(a).materializationLimit,4096);
 assert.deepEqual(stripped(a),stripped(exec(s,undefined,"reference")));
});
test("S5C R02 reject malformed or reference envelope before execution",()=>{
 const s=make(7),before=snapshotPC2A1Session(s);
 let called=0;const accessor={get fuel(){called++;return 1},materialization:1};
 const cases=[null,[],1,{}, {fuel:0,materialization:1},{fuel:-1,materialization:1},{fuel:1.5,materialization:1},{fuel:NaN,materialization:1},{fuel:Infinity,materialization:1},{fuel:1048577,materialization:1},{fuel:1,materialization:262145},{fuel:1,materialization:0},{fuel:1},{fuel:1,materialization:1,extra:1},{fuel:1,materialization:1,[Symbol()]:1},accessor,Object.create({fuel:1,materialization:1})];
 for(const value of cases){const r=exec(s,value);assert.equal(r.diagnostic,"INVALID_RESOURCE_PROFILE");assert.strictEqual(r.session,s);assert.deepEqual(r.attemptedTrace,[]);assert.deepEqual(r.committedTrace,[]);}
 assert.equal(called,0);const r=exec(s,{fuel:8192,materialization:16384},"reference");assert.equal(r.diagnostic,"INVALID_RESOURCE_PROFILE");assert.strictEqual(r.session,s);assert.deepEqual(r.attemptedTrace,[]);assert.equal(snapshotPC2A1Session(s),before);
});
test("S5C R03 finite extended fuel, default still rejects",()=>{
 const s=make(Array(520).fill(null)),before=snapshotPC2A1Session(s),a=exec(s);
 rollback(s,a,"EXECUTION_FUEL_EXHAUSTED");assert.equal(acc(a).fuelUsed,512);
 const b=exec(s,{fuel:1024,materialization:4096});assert.equal(b.diagnostic,null);assert.equal(b.result,null);assert.ok(acc(b).fuelUsed>512&&acc(b).fuelUsed<=1024);assert.equal(snapshotPC2A1Session(s),before);
 const small=make([null,7,null]);assert.deepEqual(stripped(exec(small)),stripped(exec(small,{fuel:1024,materialization:16384})));
});
test("S5C R04 nested H exact budget and one-less rollback",()=>{
 const s=make({"$rel/a":{"$rel/x":1,"$rel/y":2},"$rel/b":3}),before=snapshotPC2A1Session(s),a=exec(s);
 assert.equal(a.diagnostic,null);assert.deepEqual(a.result,{a:{x:1,y:2},b:3});const v=acc(a);assert.ok(v.probeFuel>0);assert.equal(v.fuelUsed,v.realFuel+v.probeFuel);
 const b=exec(s,{fuel:v.fuelUsed,materialization:4096});assert.deepEqual(stripped(a),stripped(b));
 const c=exec(s,{fuel:v.fuelUsed-1,materialization:4096});rollback(s,c,"EXECUTION_FUEL_EXHAUSTED");assert.equal(acc(c).fuelUsed,v.fuelUsed-1);assert.equal(acc(c).fuelUsed,acc(c).probeFuel+acc(c).realFuel);
 assert.equal(snapshotPC2A1Session(s),before);
 const bad=make({"$rel/a":{$obj:{$ref:"$rel/b"},$rel:"="},"$rel/b":2});
 const x=exec(bad),y=exec(bad,{fuel:8192,materialization:16384});assert.notEqual(x.diagnostic,null);assert.deepEqual(stripped(x),stripped(y));
});
test("S5C R05 cumulative materialization is distinct from shape bound",()=>{
 const s=make({"$rel/a":1,"$rel/b":2}),before=snapshotPC2A1Session(s);
 const a=exec(s,{fuel:512,materialization:1});rollback(s,a,"MATERIALIZATION_LIMIT");
 const b=exec(s,{fuel:512,materialization:2});assert.equal(b.diagnostic,null);assert.deepEqual(b.result,{a:1,b:2});assert.equal(acc(b).materialized,2);
 const large=make({"$rel/4096":7});rollback(large,exec(large,{fuel:8192,materialization:16384}),"MATERIALIZATION_LIMIT");assert.equal(snapshotPC2A1Session(s),before);
});
