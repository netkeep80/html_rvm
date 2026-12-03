import test from "node:test";
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {readFileSync} from "node:fs";
import * as C from "../src/mo-core.js";
import * as J from "../src/mo-json.js";
import * as E from "../research/pc1/e1-witness.mjs";
import {createPC3S3Session} from "../research/pc2/a1-contextual-json.mjs";
import {compareIndexedS4} from "../research/pc3-s5b2b/compare.mjs";
import {createSession,runIndexed} from "../research/pc3-s5b2c/driver.mjs";
const pinned=process.env.PC3_S5B2B_REFERENCE;
const R=pinned?await import(pathToFileURL(resolve(pinned,"src/mo-core.js")).href):C;
const RJ=pinned?await import(pathToFileURL(resolve(pinned,"src/mo-json.js")).href):J;
const RE=pinned?await import(pathToFileURL(resolve(pinned,"research/pc1/e1-witness.mjs")).href):E;
const {N,P,Key,Index,Role,Tag}=C;
const n=(id,kind="null",payload=null)=>({op:"createNode",id,kind,payload});
const p=(id,owner,label,target=null)=>({op:"createRelation",id,owner,label,target});
const rb=(id,target)=>({op:"rebindRelation",id,target});
const dl=id=>({op:"deleteRelation",id});
const sn=(id,kind,payload=null)=>({op:"setNode",id,kind,payload});
const rl=(id,label)=>({op:"relabelRelation",id,label});
const mv=(id,owner,label)=>({op:"moveRelation",id,owner,...(label?{label}:{})});
const make=acts=>{const r=R.executeMOAtomically(R.createMOState(),acts);assert.equal(r.outcome.status,"OK");return r.state;};
const outcome=fn=>{try{return {value:fn()};}catch(e){if(!e.diagnostic)throw e;return {diagnostic:e.diagnostic};}};
function exactMO(a,b){
  assert.deepEqual(a,b);assert.equal(C.serializeLosslessMO(a),R.serializeLosslessMO(b));
  for(const k of ["nodes","relations"])assert.deepEqual([...a[k]],[...b[k]]);
  for(const k of ["N","P"])assert.deepEqual([...a.used[k]],[...b.used[k]]);
}
function check(tx,s,ep,required=false){
  const proof=tx.readJSONAdmission(ep);
  const old=outcome(()=>RJ.projectPlainJSON(s,ep));
  if(proof){
    assert.ok(Object.hasOwn(old,"value"));
    const v=old.value,kind=v===null?"null":Array.isArray(v)?"array":typeof v;
    assert.equal(proof.kind,kind);assert.equal(proof.length,kind==="array"?v.length:null);
    assert.ok(proof.height>=1&&proof.height<=128);
    function height(v){return v&&typeof v==="object"?1+Math.max(0,...Object.values(v).map(height)):1;}
    assert.ok(proof.height>=height(v));
    proof.kind="entity";assert.equal(tx.readJSONAdmission(ep).kind,kind);
  }else assert.deepEqual(outcome(()=>J.projectPlainJSONTransaction(tx,ep)),old);
  if(required)assert.ok(proof);
  if(old.diagnostic)assert.equal(proof,null);
  return old;
}
function all(tx,s){
  for(const id of s.nodes.keys())check(tx,s,N(id));
  for(const id of s.relations.keys())check(tx,s,P(id));
  exactMO(tx.snapshot(),s);
}
function step(tx,s,act){
  const r=R.executeMO(s,act),got=tx.apply(act);
  assert.deepEqual(got.outcome,r.outcome);all(tx,r.state);return r.state;
}
test("S5B2c Q01 positive proof and exact negative fallback",()=>{
  const vals=[n("v","number",7),n("w","string","w")],O=n("a","object"),A=n("a","array");
  const cases=[
    [[...vals],N("v"),null],
    [[O,...vals,p("x",N("a"),Key("x"),N("v")),p("y",N("a"),Key("y"),N("v")),p("meta",N("a"),Role("meta"),N("a"))],N("a"),null],
    [[A,...vals,p("y",N("a"),Index(1),N("w")),p("x",N("a"),Index(0),N("v"))],N("a"),null],
    [[O,...vals,p("x",N("a"),Key("x"),N("a")),p("y",N("a"),Index(0),N("v"))],N("a"),"JSON_LABEL_KIND"],
    [[O,...vals,p("x",N("a"),Key("x"),N("v")),p("y",N("a"),Key("x"),N("w"))],N("a"),"JSON_DUPLICATE_KEY"],
    [[A,...vals,p("x",N("a"),Index(0),N("a")),p("y",N("a"),Index(0),N("v"))],N("a"),"JSON_DUPLICATE_INDEX"],
    [[A,...vals,p("x",N("a"),Index(1),N("v"))],N("a"),"JSON_SPARSE_ARRAY"],
    [[O,p("x",N("a"),Key("x"))],N("a"),"JSON_UNBOUND_MEMBER"],
    [[O,...vals,p("r",N("a"),Role("meta"),N("v")),p("x",N("a"),Key("x"),P("r"))],N("a"),"JSON_RELATION_TARGET"],
    [[...vals,p("x",N("v"),Key("x"),N("w"))],N("v"),"JSON_SCALAR_HAS_MEMBERS"],
    [[n("a","entity")],N("a"),"JSON_UNSUPPORTED_NODE"],
    [[O,p("x",N("a"),Key("x"),N("a"))],N("a"),"JSON_CYCLE"],
    [[O,...vals,p("x",N("a"),Key("x"),N("a")),p("y",N("a"),Key("x"),N("v"))],N("a"),"JSON_CYCLE"],
    [[O,...vals,p("x",N("a"),Key("x"),N("v"))],P("x"),"JSON_ROOT_NOT_NODE"]
  ];
  for(const [acts,ep,d] of cases){
    const s=make(acts),tx=C.beginMOTransaction(s);tx.prepareJSONAdmission();
    assert.equal(check(tx,s,ep,d===null).diagnostic??null,d);exactMO(tx.finish(),s);
  }
  const acts=Array.from({length:132},(_,i)=>n("d"+i,i===131?"null":"object"));
  for(let i=0;i<131;i++)acts.push(p("p"+i,N("d"+i),Key("x"),N("d"+(i+1))));
  const s=make(acts),tx=C.beginMOTransaction(s);tx.prepareJSONAdmission();
  assert.equal(tx.readJSONAdmission(N("d0")),null);
  assert.ok(Object.hasOwn(check(tx,s,N("d0")),"value"));
  exactMO(tx.finish(),s);
  console.log("S5B2c Q01 cases",cases.length+1);
});
function fixture(){
 return make([n("a","object"),n("b","object"),n("c","array"),n("v","number",7),n("w","string","w"),
  p("a",N("a"),Key("b"),N("b")),p("b",N("b"),Key("c"),N("c")),p("c",N("c"),Index(0),N("v")),
  p("share",N("a"),Key("shared"),N("c")),p("meta",P("a"),Key("0"),P("b")),{op:"setRoots",roots:[N("a")]}]);
}
test("S5B2c Q02 all raw writes, aliases and typed IDs",()=>{
 let s=fixture(),tx=C.beginMOTransaction(s);tx.prepareJSONAdmission();
 all(tx,s);
 for(const a of [
  rb("c",N("w")),sn("w","entity"),sn("w","string","restored"),rb("c",null),rb("c",N("v")),
  rl("c",Key("0")),rl("c",Role("0")),rl("c",Index(0)),
  mv("c",N("b"),Key("another")),mv("c",N("c"),Index(0)),dl("c"),
  p("new",N("c"),Index(0),N("w")),{op:"reassert",id:"new",freshId:"new2"},
  n("fresh"),{op:"deleteNode",id:"fresh"},{op:"setRoots",roots:[P("a"),N("a")]},
  p("extra",N("c"),Tag("ignored"),N("a")),rb("extra",N("c")),
  rb("new2",N("a")),rb("new2",N("v")),
  p("alias",N("b"),Key("share"),N("c")),sn("v","object"),sn("v","number",8)
 ])s=step(tx,s,a);
 assert.ok(tx.accounting().jsonAdmission.safeRebinds>0);
 exactMO(tx.finish(),s);
});
test("S5B2c Q03 nested rollback and E1 rejection do not retain invalid proofs",()=>{
 const initial=fixture(),tx=C.beginMOTransaction(initial);tx.prepareJSONAdmission();
 let s=initial;
 const a=tx.savepoint({retainBaseline:true});s=step(tx,s,rb("c",N("a")));
 const b=tx.savepoint({canonicalOrder:true});s=step(tx,s,rb("c",N("w")));s=step(tx,s,n("new"));
 tx.release(b);all(tx,s);
 tx.rollback(a);all(tx,initial);
 const before=tx.snapshot(),got=tx.applyBatch([rb("c",N("a")),n("v")]);
 assert.equal(got.outcome.diagnostic,"NO_RESURRECTION");all(tx,before);
 const mark=tx.savepoint();step(tx,before,rb("c",N("a")));tx.rollback(mark);
 all(tx,before);exactMO(tx.finish(),before);
 let e=RE.createE1State(initial);e=RE.createFrame(e,{id:"f",E:"c",O:"c",R:"c",S:"c"}).state;
 const et=E.beginE1Transaction(e);et.prepareJSONAdmission();
 assert.ok(et.readJSONAdmission(N("a")));
 assert.equal(et.apply(rb("c",null)).outcome.diagnostic,"UNBOUND_SLOT");
 assert.ok(et.readJSONAdmission(N("a")));
 assert.deepEqual(et.projectPlainJSON(N("a")),RJ.projectPlainJSON(e.mo,N("a")));
 const m=et.savepoint({canonicalOrder:true});assert.equal(et.apply(rb("c",N("a"))).outcome.status,"OK");
 assert.equal(et.readJSONAdmission(N("a")),null);
 et.rollback(m);assert.ok(et.readJSONAdmission(N("a")));
 const final=et.finish();exactMO(final.mo,e.mo);assert.deepEqual([...final.frames],[...e.frames]);assert.deepEqual([...final.usedFrames],[...e.usedFrames]);
});
test("S5B2c Q04 off-path malformed registry must fail before local write",()=>{
 const fragment=JSON.parse(readFileSync(new URL("../research/pc3-s4/fixture.json",import.meta.url),"utf8")).registry["#"];
 const first=runIndexed(createSession(JSON.stringify(fragment)));assert.equal(first.diagnostic,null);
 const s=first.session,root=s.state.mo.relations.get(s.namespace.get("#")).target;
 const cases=[
  [[p("bad",root,Index(0),root)],"JSON_LABEL_KIND"],
  [[p("bad",root,Key("bad"))],"JSON_UNBOUND_MEMBER"],
  [[p("bad",root,Key("bad"),root)],"JSON_CYCLE"],
  [[p("bad",root,Key("FullReportColumnsArray"),root)],"AMBIGUOUS_CONTEXT_PATH"],
  [[n("badN","number",1),p("bad",root,Key("bad"),N("badN")),p("bad2",root,Key("bad"),N("badN"))],"JSON_DUPLICATE_KEY"],
  [[n("badN","number",1),p("bad",root,Key("bad"),N("badN")),p("badChild",N("badN"),Key("x"),root)],"JSON_SCALAR_HAS_MEMBERS"]
 ];
 for(const [actions,d] of cases){
  const r=R.executeMOAtomically(s.state.mo,actions);assert.equal(r.outcome.status,"OK");
  const input={...s,state:{...s.state,mo:r.state}};
  const result=compareIndexedS4(input);assert.equal(result.diagnostic,d);
  assert.strictEqual(result.session,input);assert.deepEqual(result.committedTrace,[]);
  if(d!=="AMBIGUOUS_CONTEXT_PATH")assert.ok(result.backendAccounting.beforeCommit.mo.jsonAdmission.misses>0);
 }
});
test("S5B2c Q06 existing/missing coordinate, array extension, capability guard",()=>{
 const ref=x=>({$ref:x});
 for(const source of [
  {A:{x:1},$obj:7,$rel:"=",$sub:ref("$ent/A/x")},
  {A:{x:1},$obj:7,$rel:"=",$sub:ref("$ent/A/y")},
  {A:[1],$obj:7,$rel:"=",$sub:ref("$ent/A/3")},
  {A:[1],$obj:7,$rel:"=",$sub:ref("$ent/A/0")},
  {A:1,$obj:7,$rel:"=",$sub:ref("$ent/A/x")},
  {S:[7],$rel:[{$obj:[0,1,2],$rel:"foreachobj",$sub:{$obj:ref("$obj"),$rel:"get",$sub:ref("$$ent/S")}}]}
 ]){
  const r=compareIndexedS4(createPC3S3Session(source));assert.ok(r.backendAccounting);
 }
});
