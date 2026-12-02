import test from "node:test";
import assert from "node:assert/strict";
import {runComparison,expectedModelCounts,checkAccounting} from "../research/pj-x2a/compare.mjs";
import {initialize} from "../research/pj-x2a/carrier.mjs";
const mutate=fn=>runComparison((f,h)=>{const c=initialize(f,h);if(f.id==="A01"&&!h)fn(c);return c});
const agg=r=>r.reports[0], row=r=>agg(r).fixtures.find(f=>f.id==="A01").rows[0];
function metrics(r,attempted,executed,matches){
 const a=agg(r);assert.deepEqual([a.planned,a.attempted,a.executed,a.matches],[16,attempted,executed,matches]);
 assert.equal(a.C,16/46);assert.equal(a.L,executed/16);assert.equal(a.Q,executed?matches/executed:null);
 assert.ok(a.matches<=a.executed&&a.executed<=a.attempted&&a.attempted<=a.planned);
}
test("PJ-X2a exact differential ledger and accounting",()=>{
 const r=runComparison();
 for(const c of r.reports){console.log("PJ-X2a",c.carrier,c.planned,c.executed,c.matches,c.accountingStatus);for(const f of c.fixtures){if(f.init==="INIT_MISMATCH"||f.accountingStatus==="ACCOUNTING_FAIL")console.log("INIT/ACCOUNTING",f.id,JSON.stringify(f));for(const x of f.rows.filter(x=>x.status==="SUPPORTED_MISMATCH"))console.log("MISMATCH",f.id,x.ordinal,JSON.stringify(x));}}
 assert.deepEqual(r.reports.map(c=>[c.planned,c.executed,c.matches]),[[16,16,16],[46,46,46]]);
 assert.deepEqual(r.controls,{alias:true,history:true,permutation:true});assert.equal(r.semanticPass,true);assert.equal(r.accountingPass,true);assert.equal(r.pass,true);
 for(const c of r.reports)for(const f of c.fixtures){
  if(!f.admitted){assert.equal(f.accountingStatus,"N/A");assert.ok(f.rows.every(x=>!x.attempted&&!x.executed));continue}
  assert.equal(f.initialAccounting.pass,true);
  for(const x of f.rows){assert.equal(x.accountingStatus,"ACCOUNTING_PASS");assert.ok(x.observationComplete);assert.deepEqual(x.beforeCost,expectedModelCounts(x.actual.before));assert.deepEqual(x.afterCost,expectedModelCounts(x.actual.after))}
 }
 const a01=agg(r).fixtures.find(f=>f.id==="A01").initialCost;
 assert.deepEqual(a01,{containerCells:7,scalarCells:8,cellIdentityKeys:15,memberMaps:15,bucketKeys:14,bucketLists:14,incidenceSlots:14,incidenceIds:14,incidenceTargetRefs:14,overlayRecords:0,overlayKeys:0,overlayOwnerRefs:0,overlayLabels:0,overlayTargetRefs:0,rootRefs:1,usedN:15,usedP:14,allocatorCounters:2,allocatorPrefixes:2,profileFlag:1});
});
test("PJ-X2a missing G after operation cannot pass",()=>{
 const r=mutate(c=>{const old=c.observe;let i=0;c.observe=()=>{const x=old();if(++i===3)delete x.G;return x}});
 assert.equal(r.pass,false);metrics(r,16,16,15);assert.equal(row(r).phase,"AFTER_OPERATION_OBSERVATION");assert.equal(row(r).observationComplete,false);
});
test("PJ-X2a M-COST-01 missing model vector fails separately from semantics",()=>{
 const r=mutate(c=>{c.count=()=>undefined});
 metrics(r,16,16,16);assert.equal(r.semanticPass,true);assert.equal(r.accountingPass,false);assert.equal(r.pass,false);
 assert.equal(agg(r).fixtures[0].initialAccounting.pass,false);assert.equal(row(r).accountingStatus,"ACCOUNTING_FAIL");
 assert.equal(r.common.planned,16);assert.equal(r.common.comparable,15);assert.equal(r.common.rows[0].costs,null);
});
test("PJ-X2a M-COST-02 negative and incomplete model vector fails",()=>{
 const r=mutate(c=>{c.count=()=>({incidenceSlots:-1})});
 metrics(r,16,16,16);assert.equal(r.semanticPass,true);assert.equal(r.pass,false);
 const issues=agg(r).fixtures[0].initialAccounting.issues;
 assert.ok(issues.includes("COUNT_FIELDS_MISMATCH"));assert.ok(issues.includes("COUNT_INVALID:incidenceSlots"));
});
test("PJ-X2a full-shaped but incorrect vectors and invalid values fail",()=>{
 for(const bad of [x=>({...x,bucketKeys:x.bucketKeys+1}),x=>({...x,usedN:x.usedN+1}),x=>({...x,overlayRecords:0.5}),x=>({...x,rootRefs:Infinity}),x=>({...x,extra:0})]){
  const r=mutate(c=>{const old=c.count;c.count=()=>bad(old())});
  assert.equal(r.semanticPass,true);assert.equal(r.accountingPass,false);assert.equal(r.pass,false);
 }
});
test("PJ-X2a counter failure only after operation preserves executed",()=>{
 const r=mutate(c=>{const old=c.count;let i=0;c.count=()=>{if(++i===3)throw Error("after count");return old()}});
 metrics(r,16,16,16);assert.equal(r.semanticPass,true);assert.equal(r.pass,false);
 assert.equal(row(r).afterAccounting.pass,false);assert.ok(row(r).afterAccounting.issues.includes("COUNT_COLLECTION_ERROR"));
});
test("PJ-X2a before-operation exception is not execution or attempt",()=>{
 let calls=0;
 const r=mutate(c=>{const obs=c.observe,step=c.step;let i=0;c.observe=()=>{if(++i===2)throw Error("before operation");return obs()};c.step=s=>{calls++;return step(s)}});
 assert.equal(calls,0);metrics(r,15,15,15);assert.equal(r.pass,false);assert.equal(row(r).phase,"BEFORE_OPERATION");
 assert.equal(row(r).attempted,false);assert.equal(row(r).executed,false);
});
test("PJ-X2a unexpected OUT_OF_SCOPE_OP is attempted but not executed",()=>{
 const r=mutate(c=>{c.step=()=>({outcome:{status:"OUT_OF_SCOPE_OP",diagnostic:"OUT_OF_SCOPE_OP"}})});
 metrics(r,16,15,15);assert.equal(r.pass,false);const x=row(r);
 assert.equal(x.refusal,true);assert.equal(x.refusalStatus,"OUT_OF_SCOPE_OP");assert.equal(x.executed,false);assert.equal(x.nonmutation.pass,true);
});
test("PJ-X2a mutating refusal reports failed nonmutation",()=>{
 const r=mutate(c=>{const step=c.step;c.step=s=>{step(s);return {outcome:{status:"OUT_OF_SCOPE_OP",diagnostic:"OUT_OF_SCOPE_OP"}}}});
 metrics(r,16,15,15);assert.equal(row(r).nonmutation.semanticUnchanged,false);assert.equal(row(r).nonmutation.pass,false);assert.equal(r.pass,false);
});
test("PJ-X2a after-operation observation exception preserves execution",()=>{
 const r=mutate(c=>{const old=c.observe;let i=0;c.observe=()=>{if(++i===3)throw Error("after operation");return old()}});
 metrics(r,16,16,15);assert.equal(row(r).phase,"AFTER_OPERATION_OBSERVATION");assert.equal(row(r).executed,true);assert.equal(r.pass,false);
});
test("PJ-X2a unexpected step exception has no returned semantic outcome",()=>{
 const r=mutate(c=>{c.step=()=>{throw Error("operation crash")}});
 metrics(r,16,15,15);assert.equal(row(r).phase,"OPERATION_EXCEPTION");assert.equal(row(r).attempted,true);assert.equal(row(r).executed,false);assert.equal(r.pass,false);
});
test("PJ-X2a common domain exact ordered pairs and paired model vectors",()=>{
 const r=runComparison();
 const ids=[["A01",1],["A02",3],["A03",5],["A06",5],["A07c",2]].flatMap(([id,n])=>Array.from({length:n},(_,i)=>[id,i+1]));
 assert.deepEqual(r.common.rows.map(x=>[x.fixture,x.ordinal]),ids);
 assert.deepEqual([r.common.planned,r.common.matched,r.common.comparable,r.common.complete],[16,16,16,true]);
 for(const x of r.common.rows)assert.deepEqual(x.costs.aggregate,x.costs.hybrid);
 const bad=mutate(c=>{c.step=()=>({outcome:{status:"OUT_OF_SCOPE_OP",diagnostic:"OUT_OF_SCOPE_OP"}})});
 assert.equal(bad.common.planned,16);assert.equal(bad.common.matched,15);assert.equal(bad.common.comparable,15);assert.equal(bad.common.complete,false);assert.equal(bad.common.rows[0].costs,null);
});
