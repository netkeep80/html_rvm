import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {N,P,Index,Role,beginMOTransaction,validateMOState,cloneMOState} from "../../src/mo-core.js";
import {embedPlainJSONCompact} from "../../src/mo-json.js";

for(const size of [10000,50000,100000]){
  const start=performance.now();
  const {state,root}=embedPlainJSONCompact(Array.from({length:size},(_,i)=>i));
  const embedded=performance.now(),tx=beginMOTransaction(state),opened=performance.now();
  const original=tx.outgoing(root),first=original[0][0],last=original.at(-1)[0];
  const expect=step=>assert.equal(step.outcome.status,"OK");
  const probesStart=performance.now();
  for(let i=0;i<32;i++){
    const mark=tx.savepoint();
    expect(tx.apply({op:"createNode",id:"temporary",kind:"number",payload:i}));
    expect(tx.apply({op:"rebindRelation",id:first,target:N("temporary")}));
    expect(tx.apply({op:"deleteRelation",id:last}));
    assert.equal(tx.incoming(N("temporary"))[0][0],first);
    tx.rollback(mark);
  }
  const probeDone=performance.now();
  assert.deepEqual(tx.outgoing(root),original);
  const observationDone=performance.now();
  expect(tx.apply({op:"createNode",id:"committed",kind:"number",payload:777}));
  expect(tx.apply({op:"rebindRelation",id:first,target:N("committed")}));
  const counts=tx.accounting();
  const final=tx.finish();validateMOState(final);
  const finished=performance.now();
  const expected=cloneMOState(state);
  expected.nodes.set("committed",{kind:"number",payload:777});
  expected.used.N.add("committed");
  expected.relations.set(first,{...expected.relations.get(first),target:N("committed")});
  assert.deepEqual(final,expected);
  for(const sort of ["N","P"])assert.deepEqual([...final.used[sort]],[...expected.used[sort]]);
  assert.deepEqual([...final.nodes.keys()],[...expected.nodes.keys()]);
  assert.equal(final.nodes.size,size+2);assert.equal(final.relations.size,size);
  assert.equal(final.nodes.get("committed").payload,777);
  assert.deepEqual(final.relations.get(first).target,N("committed"));
  assert.deepEqual([...final.relations.keys()],[...state.relations.keys()]);
  assert.equal(final.used.N.has("temporary"),false);
  assert.equal(state.used.N.has("committed"),false);
  assert.equal(counts.attempted,98);assert.equal(counts.ok,98);
  assert.equal(counts.fullClones,1);assert.equal(counts.snapshots,0);assert.equal(counts.journalRecords,0);
  assert.equal(counts.ownerBuckets,1);assert.equal(counts.targetBuckets,size);
  console.log("PC3-S5B1 B09 EXACT",JSON.stringify({size,embedMs:Math.round(embedded-start),openMs:Math.round(opened-embedded),
    setupObservationMs:Math.round(probesStart-opened),probesMs:Math.round(probeDone-probesStart),
    indexCheckMs:Math.round(observationDone-probeDone),finishMs:Math.round(finished-observationDone),
    finalComparisonMs:Math.round(performance.now()-finished),maxRSSKiB:process.resourceUsage().maxRSS,
    ...counts,referenceScale:"NOT_RUN"}));
}
