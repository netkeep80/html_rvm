import assert from "node:assert/strict";
import {initialize} from "../pj-x2a/carrier.mjs";
import {main} from "../pj-x2a/fixtures.mjs";
import {runOracle} from "../pj-x2a/oracle.mjs";
import {expectedModelCounts} from "../pj-x2a/compare.mjs";
export const lazy="lazy-members-v1";
const ep=(sort,id)=>({sort,id}), N=id=>ep("N",id),P=id=>ep("P",id);
const index=value=>({kind:"index",value}),key=value=>({kind:"key",value}),role=value=>({kind:"role",value});
const node=(id,kind,payload=null)=>({id,kind,payload});
const state=(nodes,roots)=>({$mo:"np-state/1",nodes,relations:[],roots:roots.map(id=>["N",id]),used:{N:nodes.map(n=>n.id),P:[]}});
const create=(id,owner,label,target)=>({op:"createRelation",id,owner,label,target});
const del=id=>({op:"deleteRelation",id});
const set=(id,kind,payload)=>({op:"setNode",id,kind,...(payload===undefined?{}:{payload})});
const core=(action,status="OK",diagnostic=null)=>({api:"core",action,status,diagnostic});
const reject=(...action)=>({api:"atomic",action,status:"REJECT",diagnostic:"MISSING_RELATION"});
export const targeted=[
 {id:"T01",group:"ET",state:state([node("a","array"),node("b","object"),node("s","number",1),node("v","number",7)],["a","b","s"]),steps:[
  core(create("p",N("s"),index(0),N("v"))),core(set("s","array")),core(del("p")),
  core(create("q",N("s"),index(0),N("v"))),core(del("q")),core(set("s","number",1)),
  core(create("k",N("b"),key("0"),N("v"))),core(del("k"))]},
 {id:"T02",group:"ET",state:state([node("a","array"),node("b","object"),node("v","number",7)],["a","b"]),steps:[
  core(create("p",N("a"),index(0),N("v"))),core(create("q",N("a"),index(0),N("v"))),
  core(create("k",N("b"),key("0"),N("v"))),core(del("q")),core(del("p")),core(del("k"))]},
 {id:"T03",group:"EF",state:state([node("a","array"),node("b","object"),node("v","number",7)],["a","b"]),steps:[
  core(create("r",N("b"),role("overlay"),N("v"))),
  reject(create("p",N("a"),index(0),N("v")),del("missing")),
  core(create("p",N("a"),index(0),N("v"))),core(create("q",P("p"),role("ref"),P("p"))),
  core(del("p"),"REJECT","RELATION_REFERENCED"),core(del("q")),
  reject(del("p"),del("missing")),core(del("p")),core(del("r"))]}
];
export function expectedCounts(obs,layout){
 const counts=expectedModelCounts(obs);
 if(layout===lazy)counts.memberMaps=new Set(obs.G.relations.filter(p=>p.owner[0]==="N"&&["key","index"].includes(p.label.kind)).map(p=>p.owner[1])).size;
 return counts;
}
function verifyState(c,expected,layout){
 const before=c.count();assert.deepEqual(before,expectedCounts(expected,layout));
 assert.deepEqual(c.observe(),expected);assert.deepEqual(c.observe(),expected);
 assert.deepEqual(c.count(),before); // read paths must not materialize maps
}
export function controls(){
 const cases=[...["A01","A03","A04","A03b","A07"].map(id=>main.find(f=>f.id===id)),...targeted];
 const results=[];
 for(const hybrid of [false,true])for(const layout of [undefined,lazy]){
  let old=0,newSteps=0;const receipts=[];
  for(const f of cases){
   if(!hybrid&&f.group!=="ET")continue;
   const o=runOracle(f),c=initialize(structuredClone(f),hybrid,layout);
   verifyState(c,o.initial,layout);
   for(const [i,e] of o.ledger.entries()){
    verifyState(c,e.before,layout);
    assert.deepEqual(c.step(structuredClone(f.steps[i])),e.transition);
    assert.equal(e.transition.outcome.status,f.steps[i].status);
    if(f.steps[i].diagnostic)assert.equal(e.transition.outcome.diagnostic,f.steps[i].diagnostic);
    verifyState(c,e.after,layout);
    if(f.id==="T01"&&i===0)assert.deepEqual(e.after.V[2],{status:"THROW",diagnostic:"JSON_SCALAR_HAS_MEMBERS"});
    if(f.id==="T02"&&i===1)assert.deepEqual(e.after.V[0],{status:"THROW",diagnostic:"JSON_DUPLICATE_INDEX"});
    if(f.id==="T03"&&[1,6].includes(i))assert.deepEqual(e.after,e.before);
    if(f.id.startsWith("A"))old++;else newSteps++;
   }
   receipts.push({id:f.id,steps:f.steps.length});
  }
  assert.equal(old,hybrid?22:6);assert.equal(newSteps,hybrid?23:14);
  results.push({profile:hybrid?"hybrid":"aggregate",layout:layout??"eager",old,newSteps,receipts});
 }
 return results;
}
