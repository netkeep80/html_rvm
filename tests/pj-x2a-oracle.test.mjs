import test from "node:test";
import assert from "node:assert/strict";
import {main,auxiliary} from "../research/pj-x2a/fixtures.mjs";
import {runOracle} from "../research/pj-x2a/oracle.mjs";
const reports=new Map();
for(const fixture of [...main,...auxiliary])test("PJ-X2a oracle "+fixture.id,()=>{
 const result=runOracle(fixture);reports.set(fixture.id,result);
 for(const {step,before,transition,after} of result.ledger){
  assert.equal(transition.outcome.status,step.status);
  assert.equal(transition.outcome.diagnostic,step.diagnostic??null);
  if(step.status!=="OK")assert.deepEqual(after.G,before.G);
 }
});
test("PJ-X2a frozen domain and oracle status ledger",()=>{
 assert.equal(new Set(main.map(f=>f.id)).size,14);
 assert.equal(main.reduce((n,f)=>n+f.steps.length,0),46);
 assert.equal(main.filter(f=>f.group==="ET").length,5);
 assert.equal(main.filter(f=>f.group==="ET").reduce((n,f)=>n+f.steps.length,0),16);
 assert.equal(auxiliary.length,1);
 const count={OK:0,REJECT:0,THROW:0};
 for(const f of main)for(const row of reports.get(f.id).ledger)count[row.transition.outcome.status]++;
 assert.deepEqual(count,{OK:36,REJECT:7,THROW:3});
});
const value=v=>({status:"OK",value:v}), thrown=diagnostic=>({status:"THROW",diagnostic});
test("PJ-X2a oracle distinguishing observations",()=>{
 const R=id=>reports.get(id), L=id=>R(id).ledger;
 assert.deepEqual(L("A01")[0].after.V,[value({A:[[1,9],[1,2]],B:[[1,2],[1,2]]})]);
 assert.equal(L("A02")[0].transition.outcome.semanticChange,false);
 assert.deepEqual(L("A02")[0].before.allocator,L("A02")[0].after.allocator);
 assert.equal(L("A02")[2].transition.outcome.semanticChange,false);
 assert.equal(L("A02b")[0].transition.outcome.semanticChange,false);
 assert.equal(L("A02b")[1].transition.outcome.semanticChange,true);
 assert.deepEqual(L("A02b")[2].after.V,[thrown("JSON_UNBOUND_MEMBER")]);
 const a3=L("A03");
 assert.deepEqual(a3[4].before.V,a3[4].after.V);
 assert.equal(a3[4].after.G.relations.find(p=>p.id==="P$1").label.value,1);
 assert.equal(a3[4].after.G.relations.find(p=>p.id==="P$2").label.value,0);
 assert.deepEqual(R("A04").initial.V,R("A04b").initial.V);
 assert.notDeepEqual(R("A04").initial.G,R("A04b").initial.G);
 assert.deepEqual(L("A04")[0].after.V,[value({v:9}),value({v:9})]);
 assert.deepEqual(L("A04b")[0].after.V,[value({v:9}),value({v:1})]);
 for(const id of ["A04","A04b"]){
  const t=L(id)[0];assert.deepEqual(t.transition.born,{N:[],P:[]});assert.deepEqual(t.transition.dead,{N:[],P:[]});assert.deepEqual(t.before.G.used,t.after.G.used);assert.deepEqual(t.before.G.roots,t.after.G.roots);
 }
 const a5=L("A05");
 assert.deepEqual(a5[0].after.V,[thrown("JSON_RELATION_TARGET")]);
 assert.deepEqual(a5[2].after.V,[value([1])]);
 assert.deepEqual(a5[3].after.V,[thrown("JSON_DUPLICATE_INDEX")]);
 assert.equal(a5[3].after.G.relations.filter(p=>p.label.kind==="index").length,2);
 assert.deepEqual(R("A05b").initial.V,[thrown("JSON_CYCLE")]);
 assert.deepEqual(L("A05b")[0].after.V,[thrown("JSON_UNBOUND_MEMBER")]);
 const a7=L("A07");
 assert.deepEqual(a7[3].transition.trace,[]);
 assert.equal(a7[3].after.G.used.P.includes("f"),false);
 assert.equal(a7[4].after.G.used.P.includes("f"),true);
 assert.equal(a7[5].after.G.used.P.includes("f"),true);
 assert.equal(a7[5].after.G.relations.some(p=>p.id==="f"),false);
 assert.deepEqual(R("A07b-retired").initial.V,R("A07b-fresh").initial.V);
 const a7c=L("A07c");
 assert.deepEqual(a7c[0].before.allocator,{N:3,P:2});
 assert.deepEqual(a7c[0].after.allocator,{N:4,P:3});
 assert.deepEqual(a7c[1].after.allocator,{N:5,P:4});
 assert.equal(a7c[1].after.G.used.N.includes("N$3"),false);
 assert.equal(a7c[1].after.G.used.P.includes("P$2"),false);
});
