import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {N,P,Key,Index,Role,createMOState,executeMOCreationBatch,sameEndpoint,sameLabel} from "../../src/mo-core.js";
import {beginE1Transaction,validateE1State} from "../pc1/e1-witness.mjs";
const roles=["E","O","R","S"],n=(id,kind="null",payload=null)=>({op:"createNode",id,kind,payload});
const p=(id,owner,label,target=null)=>({op:"createRelation",id,owner,label,target});
const rb=(id,target)=>({op:"rebindRelation",id,target});
const frame=(id,parent,roles)=>({id,parent,roles});
const all=q=>({E:q,O:q,R:q,S:q});
for(const size of [10000,50000,100000]){
  const start=performance.now(),actions=[n("a","object"),n("v","number",7),n("w","number",8),n("arr","array"),p("a",N("a"),Key("0"),N("v")),p("dup",N("a"),Key("0")),p("ix",N("a"),Index(0),N("w")),p("meta",P("a"),Key("0"),P("dup")),p("r",N("arr"),Index(0),N("v")),p("s",N("arr"),Role("slot"),N("w")),n("bg","object"),p("bgslot",N("bg"),Role("slot"),N("v"))];
  for(let i=0;i<size;i++)actions.push(p("bg:"+i,N("bg"),Key(String(i)),N("v")));
  actions.push({op:"setRoots",roots:[N("arr"),P("meta")]});
  const built=executeMOCreationBatch(createMOState(),actions);assert.equal(built.outcome.status,"OK");
  const frames=new Map([["f",frame("f",null,all("r"))],["g",frame("g","f",{E:"s",O:"r",R:"s",S:"r"})]]);
  for(let i=0;i<1000;i++)frames.set("b"+i,frame("b"+i,null,all("bgslot")));
  const state={mo:built.state,frames,usedFrames:new Set(frames.keys())};validateE1State(state);
  const builtAt=performance.now(),tx=beginE1Transaction(state),openedAt=performance.now();
  const before=tx.accounting(),probeStart=performance.now();
  for(let i=0;i<32;i++){
    const m=tx.savepoint();
    assert.equal(tx.readNode("v").payload,7);assert.deepEqual(tx.readRelation("r").target,N("v"));
    assert.deepEqual(tx.readRoots(),state.mo.roots);
    assert.deepEqual(tx.atCoordinate(N("arr"),Index(0)).map(([id])=>id),["r"]);
    assert.deepEqual(tx.projectPlainJSON(N("arr")),[7]);
    assert.deepEqual(tx.readFrame("f"),frames.get("f"));assert.equal(tx.roleOccurrences("r").length,6);
    assert.equal(tx.apply(rb("r",N("w"))).outcome.status,"OK");
    assert.deepEqual(tx.projectPlainJSON(N("arr")),[8]);tx.rollback(m);
  }
  const probeEnd=performance.now(),after=tx.accounting();
  assert.equal(after.fullE1Validations,before.fullE1Validations);
  assert.equal(after.frameClones,before.frameClones);assert.equal(after.snapshots,0);
  assert.equal(after.mo.fullValidations,before.mo.fullValidations);
  assert.equal(after.mo.fullClones,1);assert.equal(after.mo.snapshots,0);
  assert.equal(after.mo.pointReads-before.mo.pointReads,32*14);
  assert.equal(after.mo.rootReads-before.mo.rootReads,32);
  assert.equal(after.mo.coordinateReads-before.mo.coordinateReads,32);
  assert.equal(after.mo.incidenceReads-before.mo.incidenceReads,32*4);
  assert.equal(after.mo.relationRecordsRead-before.mo.relationRecordsRead,32*5);
  assert.equal(after.roleChecks-before.roleChecks,32*6);
  assert.equal(after.roleOccurrencesRead-before.roleOccurrencesRead,32*6);
  assert.equal(after.frameReads-before.frameReads,32);
  assert.equal(after.mo.journalRecords,0);assert.equal(after.frameJournalRecords,0);
  // Independently reconstruct every coordinate, incidence and frame bucket
  // outside the measured hot loop. This is intentionally a full observation.
  const key=(owner,label)=>JSON.stringify([owner.sort,owner.id,label.kind,label.value]);
  const coordinates=new Map(),owners=new Map(),targets=new Map(),reverse=new Map(),children=new Map();
  const append=(map,k,v)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(v);};
  const epKey=ep=>JSON.stringify([ep.sort,ep.id]);
  for(const [id,r] of state.mo.relations){
    append(coordinates,key(r.owner,r.label),[id,r]);append(owners,epKey(r.owner),[id,r]);
    if(r.bound)append(targets,epKey(r.target),[id,r]);
  }
  for(const [frame,f] of frames){
    for(const role of roles)append(reverse,f.roles[role],{frame,role});
    if(f.parent!==null)append(children,f.parent,frame);
  }
  for(const bucket of coordinates.values()){const r=bucket[0][1];assert.deepEqual(tx.atCoordinate(r.owner,r.label),bucket);}
  for(const ep of [...state.mo.nodes.keys()].map(N).concat([...state.mo.relations.keys()].map(P))){
    assert.deepEqual(tx.outgoing(ep),owners.get(epKey(ep))??[]);
    assert.deepEqual(tx.incoming(ep),targets.get(epKey(ep))??[]);
  }
  for(const id of state.mo.relations.keys())assert.deepEqual(tx.roleOccurrences(id),reverse.get(id)??[]);
  for(const id of frames.keys())assert.deepEqual(tx.children(id),children.get(id)??[]);
  const obs=tx.accounting(),obsEnd=performance.now();assert.equal(obs.mo.coordinateBuckets,coordinates.size);
  assert.equal(obs.reverseBuckets,reverse.size);assert.equal(obs.childBuckets,children.size);
  const final=tx.finish();validateE1State(final);assert.deepEqual(final,state);
  for(const k of ["nodes","relations"])assert.deepEqual([...final.mo[k].keys()],[...state.mo[k].keys()]);
  for(const k of ["N","P"])assert.deepEqual([...final.mo.used[k]],[...state.mo.used[k]]);
  assert.deepEqual([...final.frames],[...frames]);assert.deepEqual([...final.usedFrames],[...state.usedFrames]);
  console.log("S5B2a C10 EXACT",JSON.stringify({size,frames:frames.size,buildMs:Math.round(builtAt-start),openMs:Math.round(openedAt-builtAt),probeMs:Math.round(probeEnd-probeStart),fullIndexCheckMs:Math.round(obsEnd-probeEnd),finishAndCompareMs:Math.round(performance.now()-obsEnd),maxRSSKiB:process.resourceUsage().maxRSS,probeCounts:after,referenceScale:"NOT_RUN"}));
}
