import test from "node:test";
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import * as C from "../src/mo-core.js";
import * as J from "../src/mo-json.js";
import * as E from "../research/pc1/e1-witness.mjs";
const pinned=process.env.PC3_S5B2A_REFERENCE;
const oldC=pinned?await import(pathToFileURL(resolve(pinned,"src/mo-core.js")).href):C;
const oldJ=pinned?await import(pathToFileURL(resolve(pinned,"src/mo-json.js")).href):J;
const oldE=pinned?await import(pathToFileURL(resolve(pinned,"research/pc1/e1-witness.mjs")).href):E;
if(pinned)console.log("S5B2a exact accepted BASE reference loaded");
const {N,P,Key,Index,Role,Tag,sameEndpoint,sameLabel}=C;
const roles=["E","O","R","S"];
const n=(id,kind="null",payload=null)=>({op:"createNode",id,kind,payload});
const p=(id,owner,label,target=null)=>({op:"createRelation",id,owner,label,target});
const roots=(...roots)=>({op:"setRoots",roots});
const rb=(id,target)=>({op:"rebindRelation",id,target});
const del=id=>({op:"deleteRelation",id});
const reassert=(id,freshId)=>({op:"reassert",id,freshId});
const all=(id,parent,q)=>({id,parent,E:q,O:q,R:q,S:q});
const vals=[n("v","number",7),n("w","number",8)];
const fixtureActions=[n("a","object"),...vals,n("arr","array"),p("a",N("a"),Key("0"),N("v")),p("dup",N("a"),Key("0")),p("ix",N("a"),Index(0),N("w")),p("meta",P("a"),Key("0"),P("dup")),p("r",N("arr"),Index(0),N("v")),p("s",N("arr"),Role("slot"),N("w")),roots(N("arr"),P("meta"))];
function mo(actions=fixtureActions){
  const r=oldC.executeMOAtomically(oldC.createMOState(),actions);
  assert.equal(r.outcome.status,"OK");return r.state;
}
function f0(){
  let s=oldE.createE1State(mo());
  s=oldE.createFrame(s,all("f",null,"r")).state;
  return oldE.createFrame(s,{id:"g",parent:"f",E:"s",O:"r",R:"s",S:"r"}).state;
}
function exactMO(a,b){
  C.validateMOState(a);assert.deepEqual(a,b);assert.equal(C.serializeLosslessMO(a),oldC.serializeLosslessMO(b));
  for(const k of ["nodes","relations"])assert.deepEqual([...a[k].keys()],[...b[k].keys()]);
  for(const k of ["N","P"])assert.deepEqual([...a.used[k]],[...b.used[k]]);
}
function exactE1(a,b){
  E.validateE1State(a);exactMO(a.mo,b.mo);
  assert.equal(E.serializeE1State(a),oldE.serializeE1State(b));
  assert.deepEqual([...a.frames],[...b.frames]);assert.deepEqual([...a.usedFrames],[...b.usedFrames]);
}
const ids=x=>x.map(([id])=>id);
function verifyMO(tx,s){
  assert.deepEqual(tx.readRoots(),s.roots);
  for(const [id,v] of s.nodes)assert.deepEqual(tx.readNode(id),v);
  for(const [id,v] of s.relations)assert.deepEqual(tx.readRelation(id),v);
  for(const sort of ["N","P"])for(const id of s.used[sort])assert.equal(tx.hasUsed({sort,id}),true);
  assert.equal(tx.readNode("absent"),undefined);assert.equal(tx.readRelation("absent"),undefined);
  assert.equal(tx.hasUsed(N("absent")),false);assert.equal(tx.hasUsed(P("absent")),false);
  for(const ep of [...s.nodes.keys()].map(N).concat([...s.relations.keys()].map(P),[N("absent"),P("absent")])){
    const out=[...s.relations].filter(([,r])=>sameEndpoint(r.owner,ep));
    assert.deepEqual(tx.outgoing(ep),out);
    assert.deepEqual(tx.incoming(ep),[...s.relations].filter(([,r])=>r.bound&&sameEndpoint(r.target,ep)));
    for(const label of [...out.map(([,r])=>r.label),Key("absent"),Index(123),Role("0"),Tag("0")]){
      assert.deepEqual(tx.atCoordinate(ep,label),out.filter(([,r])=>sameLabel(r.label,label)));
    }
  }
}
function verifyE1(tx,s){
  exactE1(tx.snapshot(),s);verifyMO(tx,s.mo);
  for(const id of s.usedFrames)assert.equal(tx.hasUsedFrame(id),true);
  for(const [id,f] of s.frames)assert.deepEqual(tx.readFrame(id),f);
  for(const id of [...s.frames.keys(),"absent"]){
    assert.deepEqual(tx.children(id),[...s.frames].filter(([,f])=>f.parent===id).map(([k])=>k));
  }
  for(const id of [...s.mo.relations.keys(),...s.mo.used.P,"absent"]){
    const occurrences=[];
    for(const [frame,f] of s.frames)for(const role of roles)if(f.roles[role]===id)occurrences.push({frame,role});
    assert.deepEqual(tx.roleOccurrences(id),occurrences);
  }
  assert.equal(tx.readFrame("absent"),undefined);assert.equal(tx.hasUsedFrame("absent"),false);
}
function moStep(tx,s,action){
  const old=oldC.executeMO(s,action),got=tx.apply(action);
  assert.equal(got.admission,"ADMITTED");
  for(const k of ["outcome","born","dead"])assert.deepEqual(got[k],old[k]);
  exactMO(tx.snapshot(),old.state);verifyMO(tx,old.state);return old.state;
}
function refRetire(s,id){
  const f=s.frames.get(id);
  const reject=diagnostic=>({state:s,outcome:{status:"REJECT",diagnostic,semanticChange:false},trace:[]});
  if(!f)return reject("MISSING_FRAME");
  if([...s.frames.values()].some(child=>child.parent===id))return reject("FRAME_ACTIVE_CHILD");
  const frames=new Map(s.frames);frames.delete(id);
  const state={...s,frames};oldE.validateE1State(state);
  return {state,outcome:{status:"OK",diagnostic:null,semanticChange:true},trace:[{op:"frame-exit",id,parent:f.parent,roles:{...f.roles},status:"OK"}]};
}
function frameStep(tx,s,op,arg,expected){
  const old=op==="createFrame"?oldE.createFrame(s,arg):refRetire(s,arg),got=tx[op](arg);
  assert.equal(old.outcome.diagnostic??old.outcome.status,expected);
  assert.deepEqual(got.outcome,old.outcome);assert.deepEqual(got.trace,old.trace);
  verifyE1(tx,old.state);return old.state;
}
function refBoundary(s,actions){
  const old=oldC.executeMOAtomically(s.mo,actions);
  if(old.outcome.status==="REJECT")return {state:s,diagnostic:old.outcome.diagnostic,old};
  const state={...s,mo:old.state};
  try{oldE.validateE1State(state);return {state,diagnostic:"OK",old};}
  catch(error){return {state:s,diagnostic:error.diagnostic,old};}
}
function boundary(tx,s,actions,expected,single=false){
  const ref=refBoundary(s,actions),got=single?tx.apply(actions[0]):tx.applyBatch(actions);
  assert.equal(ref.diagnostic,expected);
  assert.equal(got.admission,"ADMITTED");
  assert.equal(got.outcome.diagnostic??got.outcome.status,expected);
  if(expected==="OK"){
    const steps=single?[got]:got.steps;
    assert.equal(steps.length,actions.length);
    for(let i=0;i<steps.length;i++)for(const k of ["outcome","born","dead"])assert.deepEqual(steps[i][k],ref.old.trace[i][k]);
  }else if(!single){assert.equal(got.committed,0);assert.deepEqual(got.steps,[]);}
  if(expected!=="OK"&&ref.old.outcome.status==="OK")assert.equal(got.boundary,"E1");
  verifyE1(tx,ref.state);return ref.state;
}
test("S5B2a C01 typed coordinate multimap, order, update and undo",()=>{
  let s=mo(),tx=C.beginMOTransaction(s);const initial=s;verifyMO(tx,s);
  assert.deepEqual(ids(tx.atCoordinate(N("a"),Key("0"))),["a","dup"]);
  assert.deepEqual(ids(tx.atCoordinate(N("a"),Index(0))),["ix"]);
  assert.deepEqual(ids(tx.atCoordinate(P("a"),Key("0"))),["meta"]);
  assert.equal(tx.readRelation("dup").bound,false);
  const a=tx.savepoint();
  s=moStep(tx,s,p("role",N("a"),Role("0"),N("v")));s=moStep(tx,s,p("tag",N("a"),Tag("0"),N("v")));
  assert.deepEqual(ids(tx.atCoordinate(N("a"),Role("0"))),["role"]);assert.deepEqual(ids(tx.atCoordinate(N("a"),Tag("0"))),["tag"]);
  s=moStep(tx,s,{op:"moveRelation",id:"dup",owner:P("a")});assert.deepEqual(ids(tx.atCoordinate(P("a"),Key("0"))),["dup","meta"]);
  const b=tx.savepoint();s=moStep(tx,s,{op:"relabelRelation",id:"ix",label:Key("0")});
  assert.deepEqual(ids(tx.atCoordinate(N("a"),Key("0"))),["a","ix"]);
  s=moStep(tx,s,rb("dup",N("w")));s=moStep(tx,s,del("ix"));
  assert.deepEqual(ids(tx.atCoordinate(N("a"),Key("0"))),["a"]);
  tx.release(b);tx.rollback(a);exactMO(tx.snapshot(),initial);verifyMO(tx,initial);
  s=moStep(tx,initial,reassert("ix","fresh"));assert.equal([...s.relations.keys()].at(-1),"fresh");
  assert.deepEqual(ids(tx.atCoordinate(N("a"),Index(0))),["fresh"]);
  exactMO(tx.finish(),s);
});
test("S5B2a C02 shared V visitor exact diagnostics and output",()=>{
  const O=n("a","object"),A=n("a","array"),S=n("a","number",1),T=p("r",N("a"),Role("slot"),N("v"));
  const cases=[
    [[], "JSON_ROOT_REQUIRED"],
    [[O,...vals,T,roots(P("r"))],"JSON_ROOT_NOT_NODE"],
    [[n("a","entity"),roots(N("a"))],"JSON_UNSUPPORTED_NODE"],
    [[S,...vals,p("r",N("a"),Key("x"),N("v")),roots(N("a"))],"JSON_SCALAR_HAS_MEMBERS"],
    [[O,...vals,p("r",N("a"),Key("x"),N("a")),p("s",N("a"),Index(0),N("v")),roots(N("a"))],"JSON_LABEL_KIND"],
    [[O,p("r",N("a"),Key("x")),roots(N("a"))],"JSON_UNBOUND_MEMBER"],
    [[O,...vals,T,p("s",N("a"),Key("x"),P("r")),roots(N("a"))],"JSON_RELATION_TARGET"],
    [[O,...vals,p("r",N("a"),Key("x"),N("v")),p("s",N("a"),Key("x"),N("v")),roots(N("a"))],"JSON_DUPLICATE_KEY"],
    [[O,...vals,p("r",N("a"),Key("x"),N("a")),p("s",N("a"),Key("x"),N("v")),roots(N("a"))],"JSON_CYCLE"],
    [[A,...vals,p("r",N("a"),Index(0),N("a")),p("s",N("a"),Index(0),N("v")),roots(N("a"))],"JSON_DUPLICATE_INDEX"],
    [[A,p("r",N("a"),Index(1),N("a")),roots(N("a"))],"JSON_SPARSE_ARRAY"],
    [[A,p("r",N("a"),Index(0),N("a")),roots(N("a"))],"JSON_CYCLE"],
    [[O,...vals,p("r",N("a"),Key("b"),N("v")),p("s",N("a"),Key("a"),N("v")),p("meta",N("a"),Role("ignore"),N("a")),roots(N("a"))],{a:7,b:7}],
    [[A,...vals,p("r",N("a"),Index(1),N("w")),p("s",N("a"),Index(0),N("v")),roots(N("a"))],[7,8]]
  ];
  const observe=fn=>{try{return fn();}catch(e){if(!e.diagnostic)throw e;return e.diagnostic;}};
  for(const [actions,expected] of cases){
    const s=mo(actions),tx=C.beginMOTransaction(s);
    for(const fn of [()=>oldJ.projectPlainJSON(s),()=>J.projectPlainJSON(s),()=>J.projectPlainJSONIndexed(s),()=>J.projectPlainJSONTransaction(tx)])assert.deepEqual(observe(fn),expected);
    assert.equal(tx.accounting().snapshots,0);assert.equal(tx.accounting().fullValidations,1);
    exactMO(tx.finish(),s);
  }
  const bad=mo();bad.relations.set("r",{...bad.relations.get("r"),owner:N("absent")});
  assert.equal(observe(()=>oldJ.projectPlainJSON(bad)),"DANGLING_OWNER");assert.equal(observe(()=>C.beginMOTransaction(bad)),"DANGLING_OWNER");
  assert.throws(()=>J.projectPlainJSONTransaction({readNode:()=>({})}),/MO_TRANSACTION_REQUIRED/);
  console.log("S5B2a C02 exact projection cases",cases.length);
});
test("S5B2a C03 frame fresh, parent and role checks",()=>{
  let s=oldE.createE1State(mo()),tx=E.beginE1Transaction(s);
  s=frameStep(tx,s,"createFrame",all("f",null,"r"),"OK");
  s=frameStep(tx,s,"createFrame",{id:"g",parent:"f",E:"s",O:"r",R:"s",S:"r"},"OK");
  for(const [a,d] of [[all("f",null,"r"),"FRAME_NO_RESURRECTION"],[all("x","missing","r"),"MISSING_FRAME"],[all("",null,"r"),"INVALID_FRAME_ID"],[all("x",null,""),"INVALID_SLOT_ID"],[all("x",null,"missing"),"MISSING_SLOT"],[all("x",null,"dup"),"UNBOUND_SLOT"]])s=frameStep(tx,s,"createFrame",a,d);
  assert.deepEqual(tx.roleOccurrences("r"),[...roles.map(role=>({frame:"f",role})),{frame:"g",role:"O"},{frame:"g",role:"S"}]);
  assert.deepEqual(tx.children("f"),["g"]);exactE1(tx.finish(),s);
});
test("S5B2a C04 retirement and used-frame rollback",()=>{
  let s=f0(),tx=E.beginE1Transaction(s);
  s=frameStep(tx,s,"retireFrame","f","FRAME_ACTIVE_CHILD");
  s=frameStep(tx,s,"retireFrame","g","OK");assert.equal(tx.hasUsedFrame("g"),true);
  s=frameStep(tx,s,"createFrame",all("g","f","r"),"FRAME_NO_RESURRECTION");
  s=frameStep(tx,s,"retireFrame","g","MISSING_FRAME");s=frameStep(tx,s,"retireFrame","f","OK");
  const m=tx.savepoint(),before=s;
  s=frameStep(tx,s,"createFrame",all("h",null,"r"),"OK");s=frameStep(tx,s,"retireFrame","h","OK");
  tx.rollback(m);s=before;verifyE1(tx,s);assert.equal(tx.hasUsedFrame("h"),false);
  s=frameStep(tx,s,"createFrame",all("h",null,"r"),"OK");exactE1(tx.finish(),s);
});
test("S5B2a C05 atomic boundary and R0 rejection priority",()=>{
  for(const [a,d,single] of [
    [[rb("r",null),rb("r",N("w"))],"OK",false],
    [[rb("r",null)],"UNBOUND_SLOT",true],
    [[del("r")],"MISSING_SLOT",true],
    [[rb("r",null),n("v")],"NO_RESURRECTION",false],
    [[del("r"),rb("missing",N("v"))],"MISSING_RELATION",false],
    [[n("fresh"),rb("r",null)],"UNBOUND_SLOT",false],
    [[],"OK",false]
  ]){
    const s=f0(),tx=E.beginE1Transaction(s);const next=boundary(tx,s,a,d,single);
    assert.equal(tx.hasUsed(N("fresh")),false);exactE1(tx.finish(),next);
  }
});
test("S5B2a C06 diagnostic order is frame insertion then E/O/R/S",()=>{
  const z1={id:"z",E:"r",O:"s",R:"r",S:"r"},z2={...z1,E:"s",O:"r"};
  for(const [frames,d] of [
    [[z1,all("a",null,"s")],"UNBOUND_SLOT"],[[z2,all("a",null,"s")],"MISSING_SLOT"],
    [[all("z",null,"r"),all("a",null,"s")],"UNBOUND_SLOT"],
    [[all("a",null,"s"),all("z",null,"r")],"MISSING_SLOT"]
  ]){
    let s=oldE.createE1State(mo());for(const f of frames)s=oldE.createFrame(s,f).state;
    const tx=E.beginE1Transaction(s);s=boundary(tx,s,[del("s"),rb("r",null)],d);exactE1(tx.finish(),s);
  }
});
test("S5B2a C07 joint nested savepoint release and rollback",()=>{
  let s=f0(),tx=E.beginE1Transaction(s);const a=tx.savepoint(),s0=s;
  s=frameStep(tx,s,"retireFrame","g","OK");s=frameStep(tx,s,"createFrame",all("h","f","r"),"OK");
  const b=tx.savepoint(),s1=s;
  s=frameStep(tx,s,"retireFrame","h","OK");s=boundary(tx,s,[rb("r",N("w"))],"OK",true);
  s=frameStep(tx,s,"createFrame",all("h2","f","s"),"OK");tx.rollback(b);s=s1;verifyE1(tx,s);
  assert.equal(tx.hasUsedFrame("h2"),false);assert.deepEqual(tx.readRelation("r").target,N("v"));
  const c=tx.savepoint();s=frameStep(tx,s,"retireFrame","h","OK");s=frameStep(tx,s,"createFrame",all("h2","f","s"),"OK");tx.release(c);
  tx.rollback(a);s=s0;verifyE1(tx,s);assert.deepEqual([...tx.snapshot().usedFrames],["f","g"]);
  s=frameStep(tx,s,"retireFrame","g","OK");assert.equal(tx.hasUsedFrame("g"),true);
  assert.equal(tx.accounting().frameJournalRecords,0);assert.equal(tx.accounting().mo.journalRecords,0);exactE1(tx.finish(),s);
});
test("S5B2a C08 defensive observations and isolated marks",()=>{
  let s=f0();s={...s,mo:oldC.executeMO(s.mo,n("ent","entity",{deep:{a:[1]}})).state};
  const tx=E.beginE1Transaction(s),other=E.beginE1Transaction(s);
  tx.readNode("ent").payload.deep.a.push(9);tx.readRelation("r").target.id="wrong";
  tx.readRelation("r").label.value=999;tx.readRoots().splice(0);
  tx.atCoordinate(N("arr"),Index(0))[0][1].target.id="wrong";
  tx.readFrame("f").roles.E="wrong";tx.roleOccurrences("r")[0].frame="wrong";tx.children("f").splice(0);
  const snap=tx.snapshot();snap.mo.nodes.clear();snap.frames.get("f").roles.E="wrong";snap.usedFrames.clear();verifyE1(tx,s);
  const a=tx.savepoint(),b=tx.savepoint(),x=other.savepoint();
  assert.throws(()=>tx.rollback(x),/E1_SAVEPOINT_ORDER/);assert.throws(()=>tx.release(a),/E1_SAVEPOINT_ORDER/);
  assert.throws(()=>tx.finish(),/E1_SAVEPOINT_ORDER/);
  assert.equal(tx.createFrame(all("temp","f","r")).outcome.status,"OK");
  tx.release(b);tx.rollback(a);verifyE1(tx,s);assert.equal(tx.hasUsedFrame("temp"),false);
  other.rollback(x);other.finish();exactE1(tx.finish(),s);assert.throws(()=>tx.readFrame("f"),/E1_TRANSACTION_CLOSED/);
  assert.throws(()=>tx.apply(rb("r",null)),/E1_TRANSACTION_CLOSED/);
  const mt=C.beginMOTransaction(s.mo),mt2=C.beginMOTransaction(s.mo),m=mt.savepoint(),m2=mt2.savepoint();
  assert.throws(()=>mt.rollback(m2),/MO_SAVEPOINT_ORDER/);mt.rollback(m);mt2.rollback(m2);mt2.finish();mt.finish();
  assert.throws(()=>mt.readNode("v"),/MO_TRANSACTION_CLOSED/);
});
test("S5B2a C09 16 deterministic sequences, 128 exact boundaries",()=>{
  let ok=0,rejected=0;
  for(let i=0;i<16;i++){
    let s=f0(),tx=E.beginE1Transaction(s),q=i&2?"s":"r",target=N(i&1?"w":"v"),id="h_"+i;
    const a=all(id,"f",q);
    s=frameStep(tx,s,"createFrame",a,"OK");ok++;
    s=boundary(tx,s,[rb(q,target)],"OK",true);ok++;
    s=boundary(tx,s,[rb(q,null)],"UNBOUND_SLOT",true);rejected++;
    s=boundary(tx,s,[rb(q,null),rb(q,target)],"OK");ok++;
    s=frameStep(tx,s,"retireFrame",id,"OK");ok++;
    s=frameStep(tx,s,"createFrame",a,"FRAME_NO_RESURRECTION");rejected++;
    s=boundary(tx,s,[rb(q,null),n("v")],"NO_RESURRECTION");rejected++;
    s=boundary(tx,s,[del(q)],"MISSING_SLOT");rejected++;
    exactE1(tx.finish(),s);
  }
  assert.deepEqual({ok,rejected},{ok:64,rejected:64});
  console.log("S5B2a C09 exact 128/128 (64 OK / 64 REJECT)");
});
