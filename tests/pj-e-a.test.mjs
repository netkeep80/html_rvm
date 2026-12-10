import test from "node:test";
import assert from "node:assert/strict";
import {deserializeLosslessMO,losslessMOObject,N,P} from "../src/mo-reference.js";
import {select,hypermedia,mo,observeMO} from "../research/pj-e-a/projection.mjs";

const fixture={
 "a@1/d":{text:"old decision",refs:[]},
 "a@2/d":{text:"current decision",refs:["a@2/e","a@2/e"]},
 "a@2/e":{text:"same evidence",refs:["a@2/d#0"]},
 "b@2/e":{text:"same evidence",refs:[]},
 "a@2/c":{text:"cycle start",refs:["a@2/l"]},
 "a@2/l":{text:"cycle return",refs:["a@2/c","a@2/t"]},
 "a@2/t":{text:"tail",refs:[]},
 "a@2/p":{text:'{"EXEC":"write","$objref":"a@2/s"}',refs:[]},
 "a@2/s":{text:"PRIVATE_SENTINEL",refs:[]}
};
const allowed=new Set(["a@2/d","a@2/e","b@2/e","a@2/c","a@2/l","a@2/t","a@2/p"]);
function host(variant="original"){
 const data=structuredClone(fixture),reads=[],attempts=[];
 if(variant==="changed")data["a@2/s"]={text:"OTHER_PRIVATE_SENTINEL",refs:["a@2/t"]};
 if(variant==="absent")delete data["a@2/s"];
 // Trap even an accidental unauthorized lookup, not just returned data.
 const storage=new Proxy(data,{get(target,id){
  assert.ok(allowed.has(id),"unauthorized storage lookup");
  reads.push(id);
  return target[id];
 }});
 return {reads,attempts,provider:{generation:2,read(id){
  attempts.push(id);
  if(!allowed.has(id))return null;
  const note=storage[id];
  return note?{source:"fixture:"+id,text:note.text,refs:[...note.refs]}:null;
 }}};
}
// Independent, handwritten frozen expected observations; do not derive from fixture.
const expected=[
 {id:"T1",query:{indexGeneration:2,roots:["a@2/d"],depth:0,cap:4},
  status:"OK",reads:["a@2/d"],notes:{"a@2/d":{source:"fixture:a@2/d",text:"current decision"}},links:{}},
 {id:"T2",query:{indexGeneration:2,roots:["a@2/d"],depth:2,cap:4},
  status:"OK",reads:["a@2/d","a@2/e"],notes:{"a@2/d":{source:"fixture:a@2/d",text:"current decision"},"a@2/e":{source:"fixture:a@2/e",text:"same evidence"}},
  links:{"a@2/d#0":"a@2/e","a@2/d#1":"a@2/e","a@2/e#0":"a@2/d#0"}},
 {id:"T3",query:{indexGeneration:2,roots:["a@2/e","b@2/e"],depth:0,cap:4},
  status:"OK",reads:["a@2/e","b@2/e"],notes:{"a@2/e":{source:"fixture:a@2/e",text:"same evidence"},"b@2/e":{source:"fixture:b@2/e",text:"same evidence"}},links:{}},
 {id:"T4",query:{indexGeneration:1,roots:["a@1/d"],depth:2,cap:4},
  status:"STALE",reads:[],notes:{},links:{}},
 {id:"T5",query:{indexGeneration:2,roots:["a@2/c"],depth:3,cap:2},
  status:"LIMITED",reads:["a@2/c","a@2/l"],notes:{"a@2/c":{source:"fixture:a@2/c",text:"cycle start"},"a@2/l":{source:"fixture:a@2/l",text:"cycle return"}},
  links:{"a@2/c#0":"a@2/l","a@2/l#0":"a@2/c"}},
 {id:"T6",query:{indexGeneration:2,roots:["a@2/p","a@2/s"],depth:1,cap:4},
  status:"UNAVAILABLE",reads:["a@2/p"],notes:{"a@2/p":{source:"fixture:a@2/p",text:'{"EXEC":"write","$objref":"a@2/s"}'}},links:{}}
];
const bytes=x=>Buffer.byteLength(JSON.stringify(x),"utf8");
const sourceBytes=(...f)=>f.reduce((n,x)=>n+Buffer.byteLength(x.toString(),"utf8"),0);
function run(c,adapter,variant){
 const h=host(variant),wire=adapter(select(h.provider,c.query));
 const actual=adapter===mo?observeMO(wire):wire;
 const oracle={generation:2,status:c.status,notes:c.notes,links:c.links};
 assert.deepEqual(actual,oracle);
 assert.deepEqual(h.reads,c.reads);
 assert.deepEqual(h.attempts,c.id==="T6"?["a@2/p","a@2/s"]:c.reads);
 const useful=Object.keys(c.notes).filter(id=>Object.hasOwn(actual.notes,id)&&actual.notes[id].source===c.notes[id].source&&actual.notes[id].text===c.notes[id].text).length;
 const missing=Object.keys(c.notes).length-useful,unexpected=Object.keys(actual.notes).filter(id=>!Object.hasOwn(c.notes,id)).length;
 const metrics={reads:h.reads.length,useful,missing,unexpected,links:Object.keys(actual.links).length,bytes:bytes(wire)};
 if(adapter===mo){
  const state=deserializeLosslessMO(wire.graph);
  assert.deepEqual(losslessMOObject(state),wire.graph);
  assert.deepEqual(state.roots,c.reads.map(N));
  assert.equal(state.nodes.size,Object.keys(c.notes).length);
  assert.equal(state.relations.size,Object.keys(c.links).length);
  assert.deepEqual([...state.used.N].sort(),Object.keys(c.notes).sort());
  assert.deepEqual([...state.used.P].sort(),Object.keys(c.links).sort());
  if(c.id==="T2"){
   assert.deepEqual(state.relations.get("a@2/d#0").target,N("a@2/e"));
   assert.deepEqual(state.relations.get("a@2/d#1").target,N("a@2/e"));
   assert.deepEqual(state.relations.get("a@2/e#0").target,P("a@2/d#0"));
  }
  metrics.N=state.nodes.size;metrics.P=state.relations.size;
 }
 return {wire,metrics};
}
for(const c of expected)test("PJ-E-A "+c.id+" exact independent observations, read boundary and G",()=>{
 const a=run(c,hypermedia),b=run(c,mo);
 if(c.id==="T6"){
  for(const variant of ["changed","absent"]){
   assert.deepEqual(run(c,hypermedia,variant).wire,a.wire);
   assert.deepEqual(run(c,mo,variant).wire,b.wire);
  }
  for(const wire of [a.wire,b.wire]){
   assert.ok(!JSON.stringify(wire).includes("PRIVATE_SENTINEL"));
   assert.ok(!JSON.stringify(wire).includes("fixture:a@2/s"));
  }
 }
 console.log("PJ-E-A RECEIPT "+JSON.stringify({id:c.id,A:a.metrics,B:b.metrics}));
});
test("PJ-E-A adapter source accounting (not whole-system size or token count)",()=>{
 const A=sourceBytes(hypermedia),B=sourceBytes(mo,observeMO);
 assert.ok(A>0&&B>0);
 console.log("PJ-E-A COST "+JSON.stringify({A,B,sharedSelection:sourceBytes(select),tokens:"N/A"}));
});
