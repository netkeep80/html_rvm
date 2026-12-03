import test from "node:test";
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import * as C from "../src/mo-core.js";
import * as E from "../research/pc1/e1-witness.mjs";
const pinned=process.env.PC3_S5B2B_REFERENCE;
const R=pinned?await import(pathToFileURL(resolve(pinned,"src/mo-core.js")).href):C;
const RE=pinned?await import(pathToFileURL(resolve(pinned,"research/pc1/e1-witness.mjs")).href):E;
const {N,P,Key,Role}=C;
const n=(id,kind="null",payload=null)=>({op:"createNode",id,kind,payload});
const p=(id,owner,label,target=null)=>({op:"createRelation",id,owner,label,target});
const rb=(id,target)=>({op:"rebindRelation",id,target});
const del=id=>({op:"deleteRelation",id});
const roots=(...roots)=>({op:"setRoots",roots});
const all=(id,q,parent=null)=>({id,parent,E:q,O:q,R:q,S:q});
const ids=entries=>entries.map(([id])=>id);
function mo(actions){
 const r=R.executeMOAtomically(R.createMOState(),actions);
 assert.equal(r.outcome.status,"OK");return r.state;
}
function fixture(){
 return mo([n("a","object"),n("v","number",7),n("w","number",8),n("dead"),{op:"deleteNode",id:"dead"},
 p("a",N("a"),Key("x"),N("v")),p("other",N("a"),Key("x"),N("w")),p("unbound",P("a"),Role("meta")),
 p("dead",N("a"),Role("dead")),del("dead"),roots(N("a"))]);
}
function exact(a,b){
 assert.deepEqual(a,b);assert.equal(C.serializeLosslessMO(a),R.serializeLosslessMO(b));
 for(const k of ["nodes","relations"])assert.deepEqual([...a[k]],[...b[k]]);
 for(const k of ["N","P"])assert.deepEqual([...a.used[k]],[...b.used[k]]);
}
function exactE(a,b){
 exact(a.mo,b.mo);assert.deepEqual([...a.frames],[...b.frames]);assert.deepEqual([...a.usedFrames],[...b.usedFrames]);
}
const ok=r=>assert.equal(r.outcome.status,"OK");
function baseline(tx,mark,state,ep){
 const map=ep.sort==="N"?state.nodes:state.relations;
 assert.deepEqual(tx.readAt(mark,ep),map.get(ep.id));assert.equal(tx.hasUsedAt(mark,ep),state.used[ep.sort].has(ep.id));
}
test("S5B2b.1 D01 retained baseline distinguishes live, dead-used and unknown",()=>{
 const s=fixture(),tx=C.beginMOTransaction(s),m=tx.savepoint({retainBaseline:true});
 for(const ep of [N("a"),P("a"),N("dead"),P("dead"),N("unknown"),P("unknown"),P("unbound")])baseline(tx,m,s,ep);
 ok(tx.apply(rb("a",N("w"))));ok(tx.apply({op:"moveRelation",id:"other",owner:P("a")}));
 ok(tx.apply(n("new")));ok(tx.apply(p("new",N("a"),Key("new"),N("new"))));ok(tx.apply(roots(P("a"),N("a"))));
 for(const ep of [N("a"),P("a"),P("other"),N("new"),P("new"),N("dead"),P("dead")])baseline(tx,m,s,ep);
 assert.deepEqual(tx.readRelation("a").target,N("w"));assert.deepEqual(tx.readRootsAt(m),s.roots);
 assert.deepEqual(tx.readRoots(),[P("a"),N("a")]);tx.readAt(m,P("a")).target.id="bad";tx.readRootsAt(m).splice(0);
 baseline(tx,m,s,P("a"));assert.deepEqual(tx.readRootsAt(m),s.roots);
 assert.equal(tx.accounting().retainedRecordPreimages,4);assert.equal(tx.accounting().retainedUsedPreimages,2);
 tx.rollback(m);assert.throws(()=>tx.readAt(m,P("a")),/MO_BASELINE_REQUIRED/);exact(tx.finish(),s);
});
test("S5B2b.1 D02 nested rewind/release retains outer first preimage",()=>{
 const s=fixture(),tx=C.beginMOTransaction(s),m=tx.savepoint({retainBaseline:true});
 const changed=R.executeMO(s,rb("a",N("w"))).state;ok(tx.apply(rb("a",N("w"))));
 let i=tx.savepoint({retainBaseline:true});
 for(const a of [rb("a",null),del("other"),n("t"),p("t",N("a"),Key("t"),N("t"))])ok(tx.apply(a));
 for(const ep of [P("a"),P("other"),N("t"),P("t")]){baseline(tx,i,changed,ep);baseline(tx,m,s,ep);}
 tx.rollback(i);assert.throws(()=>tx.readAt(i,P("a")),/MO_BASELINE_REQUIRED/);exact(tx.snapshot(),changed);
 baseline(tx,m,s,P("a"));
 i=tx.savepoint({retainBaseline:true});ok(tx.apply(del("other")));ok(tx.apply(n("t")));tx.release(i);
 assert.throws(()=>tx.hasUsedAt(i,N("t")),/MO_BASELINE_REQUIRED/);baseline(tx,m,s,P("other"));baseline(tx,m,s,N("t"));
 tx.rollback(m);exact(tx.finish(),s);
});
test("S5B2b.1 D03 rejected reassert cannot pollute retained used or record baseline",()=>{
 const s=R.executeMOAtomically(fixture(),[p("self",N("a"),Role("self")),
 {op:"moveRelation",id:"self",owner:P("self")},rb("self",P("self"))]).state;
 const tx=C.beginMOTransaction(s),m=tx.savepoint({retainBaseline:true}),a={op:"reassert",id:"self",freshId:"fresh"};
 const old=R.executeMO(s,a),got=tx.apply(a);assert.equal(old.outcome.diagnostic,"DANGLING_OWNER");assert.deepEqual(got.outcome,old.outcome);
 baseline(tx,m,s,P("self"));baseline(tx,m,s,P("fresh"));assert.equal(tx.hasUsed(P("fresh")),false);
 ok(tx.apply({op:"moveRelation",id:"self",owner:N("a")}));ok(tx.apply(rb("self",N("v"))));ok(tx.apply(a));
 baseline(tx,m,s,P("self"));baseline(tx,m,s,P("fresh"));assert.equal(tx.hasUsed(P("fresh")),true);
 tx.rollback(m);exact(tx.finish(),s);
});
test("S5B2b.1 D04 canonical probe order, new births and nested restoration",()=>{
 const s=mo([n("x","object"),n("v","number",1),...["z","a","m"].map(id=>p(id,N("x"),Key("k"),N("v")))]);
 const tx=C.beginMOTransaction(s);
 assert.deepEqual(ids(tx.atCoordinate(N("x"),Key("k"))),["z","a","m"]);
 const outer=tx.savepoint({canonicalOrder:true});
 assert.deepEqual(ids(tx.atCoordinate(N("x"),Key("k"))),["a","m","z"]);
 ok(tx.apply(p("b",N("x"),Key("k"),N("v"))));
 assert.deepEqual(ids(tx.outgoing(N("x"))),["a","m","z","b"]);
 const inner=tx.savepoint({canonicalOrder:true});assert.deepEqual(ids(tx.outgoing(N("x"))),["a","b","m","z"]);
 ok(tx.apply(p("c",N("x"),Key("k"),N("v"))));assert.deepEqual(ids(tx.outgoing(N("x"))),["a","b","m","z","c"]);
 tx.rollback(inner);assert.deepEqual(ids(tx.outgoing(N("x"))),["a","m","z","b"]);
 const i=tx.savepoint({canonicalOrder:true});ok(tx.apply(p("c",N("x"),Key("k"),N("v"))));tx.release(i);
 assert.deepEqual(ids(tx.outgoing(N("x"))),["a","m","z","b","c"]);
 tx.release(outer);assert.deepEqual(ids(tx.outgoing(N("x"))),["z","a","m","b","c"]);
 let expected=R.executeMOAtomically(s,[p("b",N("x"),Key("k"),N("v")),p("c",N("x"),Key("k"),N("v"))]).state;
 exact(tx.finish(),expected);
 let f=RE.createE1State(s);f=RE.createFrame(f,all("z","z")).state;f=RE.createFrame(f,all("a","a")).state;
 const ft=E.beginE1Transaction(f),actions=[rb("z",null),del("a")];
 assert.equal(ft.applyBatch(actions).outcome.diagnostic,"UNBOUND_SLOT");
 const fm=ft.savepoint({canonicalOrder:true});
 const canonical=RE.deserializeE1State(RE.serializeE1State(f)),r=R.executeMOAtomically(canonical.mo,actions);
 assert.equal(r.outcome.status,"OK");assert.throws(()=>RE.validateE1State({...canonical,mo:r.state}),/MISSING_SLOT/);
 assert.equal(ft.applyBatch(actions).outcome.diagnostic,"MISSING_SLOT");
 ok(ft.createFrame(all("b","z")));assert.deepEqual(ft.roleOccurrences("z").map(x=>x.frame),[...Array(4).fill("z"),...Array(4).fill("b")]);
 ft.rollback(fm);exactE(ft.finish(),f);
});
test("S5B2b.1 D05 joint E1 retained marks and token isolation",()=>{
 let s=RE.createE1State(fixture());s=RE.createFrame(s,all("f","a")).state;
 const tx=E.beginE1Transaction(s),foreign=E.beginE1Transaction(s),m=tx.savepoint({retainBaseline:true}),x=foreign.savepoint({retainBaseline:true});
 assert.throws(()=>tx.readAt(x,P("a")),/E1_BASELINE_REQUIRED/);
 ok(tx.apply(rb("a",N("w"))));ok(tx.createFrame(all("child","a","f")));
 const i=tx.savepoint({retainBaseline:true});ok(tx.retireFrame("child"));ok(tx.apply(n("new")));tx.release(i);
 baseline(tx,m,s.mo,P("a"));baseline(tx,m,s.mo,N("new"));
 assert.deepEqual(tx.readRootsAt(m),s.mo.roots);assert.throws(()=>tx.readAt(i,P("a")),/E1_BASELINE_REQUIRED/);
 const plain=tx.savepoint();assert.throws(()=>tx.readAt(plain,P("a")),/E1_BASELINE_REQUIRED/);tx.rollback(plain);
 tx.rollback(m);assert.equal(tx.hasUsedFrame("child"),false);assert.throws(()=>tx.readAt(m,P("a")),/E1_BASELINE_REQUIRED/);
 foreign.rollback(x);foreign.finish();exactE(tx.finish(),s);
});
test("S5B2b.1 D06 local retained preimages at 10k unrelated P",()=>{
 const actions=[n("a","object"),n("v","number",7),n("w","number",8),p("r",N("a"),Key("r"),N("v")),n("bg","object")];
 for(let i=0;i<10000;i++)actions.push(p("bg:"+i,N("bg"),Key(String(i)),N("v")));
 const r=C.executeMOCreationBatch(C.createMOState(),actions);assert.equal(r.outcome.status,"OK");
 const tx=C.beginMOTransaction(r.state);
 for(let i=0;i<32;i++){
   const m=tx.savepoint({retainBaseline:true});ok(tx.apply(rb("r",N("w"))));
   for(const ep of [P("r"),N("v"),P("unknown")])baseline(tx,m,r.state,ep);
   assert.equal(tx.accounting().retainedRecordPreimages,1);assert.equal(tx.accounting().retainedUsedPreimages,0);tx.rollback(m);
 }
 const counts=tx.accounting();
 assert.equal(counts.baselineReads,96);assert.equal(counts.baselineUsedReads,96);assert.equal(counts.baselinePreimages,32);
 assert.equal(counts.fullClones,1);assert.equal(counts.fullValidations,1);assert.equal(counts.snapshots,0);
 assert.equal(counts.retainedRecordPreimages,0);assert.equal(counts.journalRecords,0);
 exact(tx.finish(),r.state);console.log("S5B2b.1 D06 exact",JSON.stringify(counts));
});
