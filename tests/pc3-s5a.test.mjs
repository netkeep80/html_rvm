import test from "node:test";
import assert from "node:assert/strict";
import {N,P,Key,Index,Role,createMOState,executeMO,executeMOAtomically,executeMOSequence,executeMOCreationBatch,serializeLosslessMO,validateMOState} from "../src/mo-core.js";
import {embedPlainJSON,embedPlainJSONCompact,projectPlainJSON,projectPlainJSONIndexed,SequentialMOAllocator} from "../src/mo-json.js";

const n=(id,kind="null",payload=null)=>({op:"createNode",id,kind,payload});
const p=(id,owner,label,target=null)=>({op:"createRelation",id,owner,label,target});
const roots=(...roots)=>({op:"setRoots",roots});
const exact=(state,actions)=>{
  const before=serializeLosslessMO(state);
  const old=executeMOAtomically(state,actions);
  const got=executeMOCreationBatch(state,actions);
  assert.equal(got.admission,"ADMITTED");
  for(const k of ["outcome","persistence","born","dead"])assert.deepEqual(got[k],old[k],k);
  assert.equal(serializeLosslessMO(got.state),serializeLosslessMO(old.state));
  assert.equal(serializeLosslessMO(state),before);
  validateMOState(got.state);
  assert.equal(got.receipt.inputActions,actions.length);
  assert.equal(Object.hasOwn(got,"trace"),false);
  if(old.outcome.status==="REJECT"){
    const seq=executeMOSequence(state,actions);
    assert.equal(got.state,state);
    assert.equal(got.receipt.rejectedAt,seq.history.length-1);
    assert.equal(got.receipt.attempted,seq.history.length);
    assert.equal(got.receipt.committed,0);
  }else{
    assert.equal(got.receipt.rejectedAt,null);
    assert.equal(got.receipt.committed,actions.length);
    assert.equal(got.receipt.attempted,actions.length);
  }
  return got;
};
const base=()=>exact(createMOState(),[n("a","object"),n("b","number",7),p("x",N("a"),Key("x"),N("b")),roots(N("a"))]).state;
test("S5A A01 empty and restored roots exact no-op",()=>{
  const s=base();assert.equal(exact(s,[]).outcome.semanticChange,false);
  assert.equal(exact(s,[roots(N("b")),roots(N("a"))]).outcome.semanticChange,false);
  assert.equal(exact(s,[roots(N("b"),P("x"))]).outcome.semanticChange,true);
});
test("S5A A02 N/P typed identities, equal values, duplicate labels, unbound, P owner/target",()=>{
  const got=exact(createMOState(),[n("same","number",1),n("equal","number",1),n("o","object"),
    p("same",N("o"),Key("k"),N("same")),p("other",N("o"),Key("k"),N("equal")),
    p("u",P("same"),Role("meta")),p("ref",N("o"),Role("link"),P("u")),roots(P("ref"),N("same"))]);
  assert.equal(got.state.nodes.size,3);assert.equal(got.state.relations.size,4);
  assert.equal(got.state.relations.get("u").bound,false);
});
test("S5A A03 late duplicate rollback including used sets",()=>{
  const s=base();let x=exact(s,[n("new"),p("new",N("a"),Key("new"),N("new")),n("b")]);
  assert.equal(x.outcome.diagnostic,"NO_RESURRECTION");assert.equal(x.receipt.rejectedAt,2);
  assert.ok(!s.used.N.has("new")&&!s.used.P.has("new"));
  assert.equal(exact(s,[n("new")]).outcome.status,"OK");
});
test("S5A A04 diagnostic order and no forward references",()=>{
  const s=base();
  const cases=[
    [p("p",N("missing"),Key("x"),N("b")),"MISSING_OWNER"],
    [p("p",N("a"),Key("x"),N("later")),"MISSING_TARGET"],
    [p("p",N("a"),{kind:"index",value:-1},N("b")),"INVALID_LABEL"],
    [n("bad","number",Infinity),"INVALID_PAYLOAD"],
    [n("bad","bad"),"INVALID_NODE_KIND"],
    [roots(N("missing")),"DANGLING_ROOT"],
    [roots(N("a"),N("a")),"DUPLICATE_ROOT"],
    [p("p",N("missing"),{kind:"bad"},N("later")),"MISSING_OWNER"],
    [p("p",N("a"),Key("x"),P("p")),"MISSING_TARGET"],
    [{op:"setRoots",roots:null},"INVALID_ROOTS"]
  ];
  for(const [a,d] of cases){
    const x=exact(s,[n("earlier"),a,n("later")]);assert.equal(x.outcome.diagnostic,d);
    assert.equal(x.receipt.rejectedAt,1);
  }
});
test("S5A A05 retired identity never resurrects",()=>{
  let s=base();s=exact(s,[n("dead"),p("dead",N("a"),Key("d"),N("dead"))]).state;
  s=executeMO(s,{op:"deleteRelation",id:"dead"}).state;
  s=executeMO(s,{op:"deleteNode",id:"dead"}).state;
  for(const a of [n("dead"),p("dead",N("a"),Key("d"),N("b"))]){
    const x=exact(s,[n("temp"),a]);assert.equal(x.outcome.diagnostic,"NO_RESURRECTION");
    assert.ok(!s.used.N.has("temp"));
  }
});
test("S5A A06 out of scope is not a semantic result; entire batch refused",()=>{
  const s=base(),before=serializeLosslessMO(s);
  for(const a of [{op:"deleteNode",id:"b"},{op:"rebindRelation",id:"x",target:N("a")},{op:"unknown"},null]){
    const got=executeMOCreationBatch(s,[n("before"),a]);
    assert.equal(got.admission,"OUT_OF_SCOPE");assert.equal(got.outcome,null);
    assert.equal(got.receipt.refusedAt,1);assert.equal(got.receipt.attempted,0);assert.equal(got.state,s);
    assert.equal(serializeLosslessMO(s),before);
  }
});
test("S5A A07 seeded 64 bounded differential batches",()=>{
  let seed=0x5a17;const rand=k=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>16)%k;};
  let ok=0,bad=0;const histogram=Array(8).fill(0);
  for(let i=0;i<64;i++){
    const s=base(),a=[n("n0","number",rand(11)),n("n1","string",String(rand(7))),p("p0",N("a"),Key("k"+rand(3)),N("n0")),p("p1",P("p0"),Role("meta"),N("n1"))];
    const variant=rand(8);histogram[variant]++;
    if(variant===0)a.push(n("a"));
    else if(variant===1)a.push(p("p2",N("unknown"),Key("z"),N("n0")));
    else if(variant===2)a.push(roots(N("a"),N("a")));
    else if(variant===3)a.push(p("p1",N("a"),Key("z"),N("n1")));
    else if(variant===4)a.push(p("p2",N("a"),Key("z"),P("missing")));
    else if(variant===5)a.push(p("p2",P("p1"),Role("m")));
    else if(variant===6)a.push(roots(P("p1"),N("n0")));
    else a.push(n("n2","boolean",true),roots(N("n2")));
    const x=exact(s,a);if(x.outcome.status==="OK")ok++;else bad++;
  }
  assert.ok(ok>0&&bad>0);assert.equal(ok+bad,64);
  assert.deepEqual(histogram,[4,5,8,8,10,11,13,5]);
  console.log("S5A A07 seed variant histogram",JSON.stringify(histogram));
});
test("S5A A08 compact embed preserves exact identity order and G",()=>{
  const values=[null,false,0,{"z":[null,0,false,{"$rel":"="}],"a":{"":1,"$ref":"x"}},JSON.parse('{"__proto__":{"constructor":1},"2":[true],"1":0}'),[[],{},1,1]];
  for(const value of values){
    const opts=()=>({allocator:new SequentialMOAllocator({nodePrefix:"n:",relationPrefix:"p:",nodeCounter:9,relationCounter:8})});
    const old=embedPlainJSON(value,opts()),got=embedPlainJSONCompact(value,opts());
    assert.deepEqual(got.root,old.root);
    assert.equal(serializeLosslessMO(got.state),serializeLosslessMO(old.state));
    assert.deepEqual(projectPlainJSONIndexed(got.state),projectPlainJSON(old.state));
    assert.equal(got.receipt.inputActions,got.state.nodes.size+got.state.relations.size+1);
  }
});
const observed=fn=>{try{return {value:fn()}}catch(e){if(!e.diagnostic)throw e;return {diagnostic:e.diagnostic}}};
test("S5A A09 indexed projection exact diagnostics, order and sharing",()=>{
  const cases=[
    [n("a","object"),p("self",N("a"),Key("a"),N("a")),roots(N("a"))],
    [n("a","array"),n("b","number",3),p("x",N("a"),Index(0),N("b")),p("y",N("a"),Index(1),N("b")),roots(N("a"))],
    [n("a","array"),n("b"),p("x",N("a"),Index(3),N("b")),roots(N("a"))],
    [n("a","object"),p("x",N("a"),Key("k")),roots(N("a"))],
    [n("a","object"),n("b"),p("x",N("a"),Key("k"),N("b")),p("y",N("a"),Key("k"),N("b")),roots(N("a"))],
    [n("a","array"),n("b"),p("x",N("a"),Index(0),N("b")),p("y",N("a"),Index(0),N("b")),roots(N("a"))],
    [n("a","object"),n("b"),p("x",N("a"),Index(0),N("b")),roots(N("a"))],
    [n("a","object"),n("b"),p("x",N("a"),Role("meta"),N("b")),p("y",N("a"),Key("k"),P("x")),roots(N("a"))],
    [n("a","entity",{name:"x"}),roots(N("a"))],
    [n("a","number",7),n("b"),p("x",N("a"),Key("k"),N("b")),roots(N("a"))],
    [n("a","object"),n("b"),p("x",N("a"),Role("meta"),N("b")),roots(N("a"))]
  ];
  for(const actions of cases){
    const s=exact(createMOState(),actions).state;
    assert.deepEqual(observed(()=>projectPlainJSONIndexed(s)),observed(()=>projectPlainJSON(s)));
    assert.deepEqual(observed(()=>projectPlainJSONIndexed(s,P("x"))),observed(()=>projectPlainJSON(s,P("x"))));
  }
});
