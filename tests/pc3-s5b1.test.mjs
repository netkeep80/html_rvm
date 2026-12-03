import test from "node:test";
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {N,P,Key,Index,Role,Tag,createMOState,executeMO as currentExecuteMO,executeMOAtomically as currentExecuteMOAtomically,serializeLosslessMO,validateMOState,beginMOTransaction,sameEndpoint} from "../src/mo-core.js";

const pinned=process.env.PC3_S5B1_REFERENCE ? await import(pathToFileURL(process.env.PC3_S5B1_REFERENCE).href) : null;
if(pinned)console.log("S5B1 exact accepted BASE reference loaded");
const executeMO=pinned?.executeMO??currentExecuteMO;
const executeMOAtomically=pinned?.executeMOAtomically??currentExecuteMOAtomically;
const n=(id,kind="null",payload=null)=>({op:"createNode",id,kind,payload});
const p=(id,owner,label,target=null)=>({op:"createRelation",id,owner,label,target});
const roots=(...roots)=>({op:"setRoots",roots});
const rebind=(id,target)=>({op:"rebindRelation",id,target});
const delP=id=>({op:"deleteRelation",id});
const delN=id=>({op:"deleteNode",id});
const reassert=(id,freshId)=>({op:"reassert",id,freshId});
const initial=()=>executeMOAtomically(createMOState(),[n("a","object"),n("b","number",7),n("c","array"),n("free"),p("a",N("a"),Key("x"),N("b")),p("other",N("a"),Key("x"),N("b")),p("meta",P("a"),Role("meta")),roots(N("a"))]).state;
const exactState=(a,b)=>{
  validateMOState(a);assert.equal(serializeLosslessMO(a),serializeLosslessMO(b));
  assert.deepEqual([...a.nodes.keys()],[...b.nodes.keys()]);
  assert.deepEqual([...a.relations.keys()],[...b.relations.keys()]);
  assert.deepEqual([...a.used.N],[...b.used.N]);assert.deepEqual([...a.used.P],[...b.used.P]);
};
function verifyIndex(tx,s){
  for(const ep of [...s.nodes.keys()].map(N).concat([...s.relations.keys()].map(P),[N("missing"),P("missing")])){
    assert.deepEqual(tx.outgoing(ep),[...s.relations].filter(([,r])=>sameEndpoint(r.owner,ep)));
    assert.deepEqual(tx.incoming(ep),[...s.relations].filter(([,r])=>r.bound&&sameEndpoint(r.target,ep)));
  }
}
function step(tx,s,action,checkIndex=false){
  const before=serializeLosslessMO(s),old=executeMO(s,action),got=tx.apply(action);
  assert.equal(got.admission,"ADMITTED");
  if(pinned){
    const current=currentExecuteMO(s,action);
    for(const k of ["outcome","born","dead","persistence"])assert.deepEqual(current[k],old[k],k);
    exactState(current.state,old.state);
  }
  for(const k of ["outcome","born","dead"])assert.deepEqual(got[k],old[k],JSON.stringify(action));
  assert.equal(serializeLosslessMO(s),before);
  exactState(tx.snapshot(),old.state);
  if(checkIndex)verifyIndex(tx,old.state);
  return old.state;
}
test("S5B1 B01 all ten R0 operations and no-op exact",()=>{
  let s=initial(),tx=beginMOTransaction(s);
  for(const a of [
    n("v","string","v"),p("r",N("c"),Index(0),N("v")),
    {op:"relabelRelation",id:"r",label:Index(1)},{op:"relabelRelation",id:"r",label:Index(1)},
    {op:"moveRelation",id:"r",owner:N("a"),label:Key("y")},
    {op:"moveRelation",id:"r",owner:N("a")},
    rebind("r",null),rebind("r",null),rebind("r",P("meta")),
    {op:"setNode",id:"v",kind:"entity",payload:{a:1,b:2}},
    {op:"setNode",id:"v",kind:"entity",payload:{b:2,a:1}},
    roots(N("a"),P("r")),roots(N("a"),P("r")),roots(P("r"),N("a")),roots(N("a")),
    reassert("r","r2"),delP("r2"),delN("v")
  ])s=step(tx,s,a,true);
  exactState(tx.finish(),s);
});
test("S5B1 B02 negative diagnostics and precedence exact",()=>{
  let s=initial(),tx=beginMOTransaction(s);
  for(const a of [n("a"),p("a",N("missing"),Key("x")),p("x",N("missing"),{kind:"bad"},N("missing")),p("x",N("a"),Key("x"),P("missing")),delN("a"),delN("b"),delP("a"),delP("missing"),delN("missing"),rebind("a",P("missing")),{op:"relabelRelation",id:"a",label:{kind:"bad"}},{op:"moveRelation",id:"a",owner:N("missing"),label:{kind:"bad"}},roots(N("a"),N("a")),roots(P("missing")),reassert("a","fresh"),reassert("missing","a"),{op:"setNode",id:"b",kind:"number",payload:Infinity}])s=step(tx,s,a,true);
});
test("S5B1 B03 self-reference reassert postvalidation and deletion",()=>{
  let s=initial(),tx=beginMOTransaction(s);
  for(const a of [p("self",N("a"),Tag("self")), {op:"moveRelation",id:"self",owner:P("self")},rebind("self",P("self")),reassert("self","fresh"),{op:"moveRelation",id:"self",owner:N("a")},reassert("self","fresh"),delP("self"),p("fresh",N("a"),Role("ok"))])s=step(tx,s,a,true);
  assert.ok(!s.relations.has("self")&&s.used.P.has("self"));
});
test("S5B1 B04 nested savepoint exact rollback release order and used",()=>{
  let s=initial(),tx=beginMOTransaction(s);
  const a=tx.savepoint(),s0=s;
  s=step(tx,s,delP("other"),true);
  s=step(tx,s,p("new",N("a"),Key("x"),N("b")),true);
  const b=tx.savepoint(),s1=s;
  s=step(tx,s,delP("meta"),true);
  s=step(tx,s,delP("a"),true);
  s=step(tx,s,n("new"),true);
  tx.rollback(b);s=s1;exactState(tx.snapshot(),s);verifyIndex(tx,s);
  const c=tx.savepoint();s=step(tx,s,rebind("new",N("free")),true);tx.release(c);
  tx.rollback(a);s=s0;exactState(tx.snapshot(),s);verifyIndex(tx,s);
  assert.equal(tx.accounting().journalRecords,0);
  s=step(tx,s,p("new",N("a"),Key("new")),true);
  assert.ok(s.used.P.has("new"));exactState(tx.finish(),s);
});
test("S5B1 B05 atomic batch refusal and rollback",()=>{
  let s=initial(),tx=beginMOTransaction(s);
  for(const actions of [[n("new"),p("new",N("a"),Key("new"),N("new")),delP("other")],[delP("new"),delN("new"),n("b")],[],[rebind("a",N("free")),roots(N("c"))]]){
    const old=executeMOAtomically(s,actions),got=tx.applyBatch(actions);
    if(pinned){
      const current=currentExecuteMOAtomically(s,actions);
      for(const k of ["outcome","born","dead","persistence","trace"])assert.deepEqual(current[k],old[k],k);
      exactState(current.state,old.state);
    }
    assert.equal(got.admission,"ADMITTED");assert.equal(got.outcome.status,old.outcome.status);
    assert.equal(got.outcome.diagnostic,old.outcome.diagnostic);
    assert.equal(got.committed,old.outcome.status==="OK"?actions.length:0);
    if(got.outcome.status==="REJECT"){assert.equal(got.rejectedAt,2);assert.deepEqual(got.steps,[]);}
    s=old.state;exactState(tx.snapshot(),s);verifyIndex(tx,s);
  }
  const count=tx.accounting().attempted;
  const rejected=tx.applyBatch([n("unused"),{op:"unknown"}]);
  assert.equal(rejected.admission,"OUT_OF_SCOPE");assert.equal(rejected.refusedAt,1);assert.equal(rejected.attempted,0);
  assert.equal(tx.accounting().attempted,count);exactState(tx.snapshot(),s);
});
test("S5B1 B06 typed owner/target indices and defensive copies",()=>{
  let s=initial(),tx=beginMOTransaction(s);
  for(const a of [p("p",P("a"),Role("p"),P("a")),p("q",N("a"),Key("x"),P("p")),rebind("meta",P("p")),{op:"moveRelation",id:"q",owner:P("a"),label:Tag("q")},rebind("meta",null)])s=step(tx,s,a,true);
  const observed=tx.outgoing(P("a"));observed[0][1].owner.id="corrupted";observed.pop();
  verifyIndex(tx,s);
  const m=tx.savepoint();let t=step(tx,s,delP("q"),true);t=step(tx,t,rebind("p",N("a")),true);
  tx.rollback(m);exactState(tx.snapshot(),s);verifyIndex(tx,s);
});
test("S5B1 B07 128 mixed attempts all operation types",()=>{
  let s=initial(),tx=beginMOTransaction(s),seed=0x5b17;const rand=k=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>16)%k;};
  const counts=Array(10).fill(0);let ok=0,bad=0;
  for(let i=0;i<128;i++){
    const ns=[...s.nodes.keys(),"missing"],ps=[...s.relations.keys(),"missing"];
    const ni=ns[rand(ns.length)],pi=ps[rand(ps.length)];
    const endpoint=rand(2)?N(ns[rand(ns.length)]):P(ps[rand(ps.length)]);
    const label=rand(2)?Key("k"+rand(3)):Role("m"+rand(3));
    const a=[n("n"+i,"number",i),delN(ni),p("p"+i,endpoint,label,rand(2)?N(ni):null),delP(pi),{op:"relabelRelation",id:pi,label},{op:"moveRelation",id:pi,owner:endpoint,label},rebind(pi,rand(2)?endpoint:null),{op:"setNode",id:ni,kind:"number",payload:i},roots(endpoint),reassert(pi,"r"+i)];
    const k=rand(10);counts[k]++;
    const before=tx.accounting();s=step(tx,s,a[k],true);const after=tx.accounting();
    ok+=after.ok-before.ok;bad+=after.rejected-before.rejected;
  }
  assert.ok(counts.every(x=>x>0)&&ok>0&&bad>0);assert.equal(ok+bad,128);
  console.log("S5B1 B07 variants",JSON.stringify({counts,ok,bad}));
  exactState(tx.finish(),s);
});
test("S5B1 B08 isolation token discipline and finish",()=>{
  const s=initial(),original=serializeLosslessMO(s),tx=beginMOTransaction(s);
  const token=tx.savepoint(),other=tx.savepoint();
  assert.throws(()=>tx.rollback(token),/MO_SAVEPOINT_ORDER/);assert.throws(()=>tx.finish(),/MO_SAVEPOINT_ORDER/);
  tx.release(other);assert.throws(()=>tx.release(other),/MO_SAVEPOINT_ORDER/);
  let action=n("entity","entity",{x:1});tx.apply(action);action.payload.x=9;
  const snap=tx.snapshot();snap.nodes.get("entity").payload.x=10;snap.relations.clear();
  assert.equal(tx.snapshot().nodes.get("entity").payload.x,1);
  assert.equal(serializeLosslessMO(s),original);tx.rollback(token);
  const t=tx.finish();exactState(t,s);t.nodes.clear();assert.equal(serializeLosslessMO(s),original);
  assert.throws(()=>tx.apply(n("x")),/MO_TRANSACTION_CLOSED/);
  assert.throws(()=>tx.snapshot(),/MO_TRANSACTION_CLOSED/);
});
