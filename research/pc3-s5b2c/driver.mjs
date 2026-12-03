import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPC3S3Session,executePC3S4 } from "../pc2/a1-contextual-json.mjs";
import { compareIndexedS4 } from "../pc3-s5b2b/compare.mjs";
import { projectPlainJSONIndexed } from "../../src/mo-json.js";

const ref=address=>({$ref:address});
export const source={$rel:[
  {$obj:ref("#/FullReportColumnsArray/0"),$rel:"=",$sub:ref("$rel/before")},
  {$obj:"S5B2c:prepared",$rel:"=",$sub:ref("#/FullReportColumnsArray/0")},
  {"#/FullReportColumnsArray/0":{$obj:17.5,$rel:"="},"$rel/observed":{$obj:ref("#/eq_entity_name"),$rel:"="}},
  {$obj:ref("#/FullReportColumnsArray/0"),$rel:"=",$sub:ref("$rel/after")},
  "late"
]};
export const original="$$obj/FileName", marker="S5B2c:prepared", replacement=17.5;
export const expectedCold={after:replacement,before:original,observed:"="};
export const expectedWarm={after:replacement,before:replacement,observed:"="};
export const event=(trace,op)=>trace.filter(e=>e.op===op);
export function createSession(raw){
  return createPC3S3Session(source,{registry:{late:null},rawRegistry:{"#":raw}});
}
export function runIndexed(session){
  return executePC3S4(session,{entry:"EXEC",backend:"indexed"});
}
export function failureInput(session){
  const next={...session,registry:new Map(session.registry),registryTags:new Map(session.registryTags),namespace:new Map(session.namespace)};
  for(const key of ["registry","registryTags","namespace"])next[key].delete("late");
  return next;
}
export function slotFromRun(run){
  const matches=event(run.attemptedTrace,"resolve").filter(e=>e.address==="#/FullReportColumnsArray/0"&&e.status==="OK");
  assert.ok(matches.length>0);
  assert.equal(new Set(matches.map(e=>e.slot)).size,1);
  return matches[0].slot;
}
export function verifyAccounting(run){
  const a=run.backendAccounting,c=a.beforeCommit,m=c.mo;
  assert.equal(a.backend,"indexed");assert.equal(a.committedSnapshot,run.diagnostic===null);
  assert.equal(a.metadata.entryCopies,1);assert.equal(c.fullE1Validations,1);assert.equal(c.frameClones,1);
  assert.equal(c.snapshots,0);assert.equal(c.frameJournalRecords,0);assert.equal(c.openSavepoints,0);
  assert.equal(m.fullClones,1);assert.equal(m.fullValidations,1);assert.equal(m.snapshots,0);
  assert.equal(m.journalRecords,0);assert.equal(m.openSavepoints,0);
  for(const k of ["retainedRecordPreimages","retainedUsedPreimages","retainedRootPreimages"])assert.equal(m[k],0);
  assert.ok(m.baselineReads>0);assert.ok(a.metadata.probeOverlays>0);assert.ok(a.metadata.probeWrites>0);
  const fuel=event(run.attemptedTrace,"execution-accounting")[0];
  assert.equal(fuel.fuelLimit,512);assert.equal(fuel.materializationLimit,4096);
  assert.equal(fuel.fuelUsed,fuel.realFuel+fuel.probeFuel);assert.ok(fuel.probeFuel>0);
  return a;
}
export function localCounts(run){
  const a=verifyAccounting(run),c=a.beforeCommit,m=c.mo;
  return {mo:Object.fromEntries(["attempted","ok","rejected","refused","undoneRecords","savepoints","pointReads","usedReads","rootReads","coordinateReads","incidenceReads","relationRecordsRead","baselineReads","baselineUsedReads","baselineRootReads","baselinePreimages"].map(k=>[k,m[k]])),
    e1:Object.fromEntries(["frameReads","roleQueries","childQueries","roleOccurrencesRead","childrenRead","roleChecks","frameUndo"].map(k=>[k,c[k]])),
    metadata:a.metadata,fuel:event(run.attemptedTrace,"execution-accounting")[0]};
}
// Seed cost is reported separately, never counted as local execution work.
export function admissionCounts(run){
  const a=run.backendAccounting.beforeCommit.mo.jsonAdmission;
  const {seedNodes,seedEdges,seedHits,certificates,...hot}=a;
  assert.ok(seedNodes>0);assert.ok(hot.checks>0);
  return {seed:{nodes:seedNodes,edges:seedEdges,hits:seedHits},hot,certificates};
}
export function verifyEffects(run,expected,slot){
  assert.equal(slotFromRun(run),slot);
  const t=run.attemptedTrace;
  assert.equal(event(t,"H-proof").length,1);assert.equal(event(t,"H-effect-check").length,2);
  assert.ok(event(t,"H-proof")[0].branches.some(b=>b.writes.includes(slot)));
  assert.ok(event(t,"H-effect-check").some(e=>e.R===slot&&e.status==="OK"));
  const writes=t.flatMap(e=>e.action?.op==="rebindRelation"&&e.action.id===slot?[e.action]:[]);
  assert.equal(writes.length,2);assert.notEqual(writes[0].target.id,writes[1].target.id);
  for(const [i,value] of [marker,replacement].entries()){
    const n=t.flatMap(e=>e.actions??[]).find(a=>a.op==="createNode"&&a.id===writes[i].target.id);
    assert.ok(n);assert.equal(n.payload,value);
  }
  if(expected!==null){
    assert.equal(run.diagnostic,null);assert.deepEqual(run.result,expected);
    assert.deepEqual(run.attemptedTrace,run.committedTrace);
    const r=run.session.state.mo.relations.get(slot);
    assert.deepEqual(r.target,writes[1].target);
    assert.equal(run.session.state.mo.nodes.get(r.target.id).payload,replacement);
    assert.equal(run.session.numericTags.get(r.target.id),"float");
  }else{
    assert.equal(run.diagnostic,"GLOBAL_NOT_FOUND");assert.deepEqual(run.committedTrace,[]);
    const failure=event(t,"host.load").find(e=>e.name==="late"&&e.status==="REJECT");
    assert.ok(failure);assert.ok(t.indexOf(failure)>t.indexOf(event(t,"H-effect-check").at(-1)));
    for(const action of writes)assert.equal(run.session.state.mo.used.N.has(action.target.id),false);
  }
  verifyAccounting(run);
  return writes;
}
export function verifyNoReload(run){
  assert.equal(event(run.attemptedTrace,"host-load:#:embed").length,0);
  assert.ok(event(run.attemptedTrace,"host.cache-hit").some(e=>e.name==="#"));
}
export function runControl(){
  const fragment=JSON.parse(readFileSync(new URL("../pc3-s4/fixture.json",import.meta.url),"utf8")).registry["#"];
  assert.equal(fragment.FullReportColumnsArray.length,28);
  assert.equal(fragment.FullReportColumnsArray[0],original);assert.equal(fragment.eq_entity_name,"=");
  const session=createSession(JSON.stringify(fragment));
  const cold=compareIndexedS4(session),slot=slotFromRun(cold);
  verifyEffects(cold,expectedCold,slot);
  const warm=compareIndexedS4(cold.session);
  verifyEffects(warm,expectedWarm,slot);verifyNoReload(warm);
  assert.notDeepEqual(warm.session.state.mo.relations.get(slot).target,cold.session.state.mo.relations.get(slot).target);
  const fail=failureInput(cold.session),rejected=compareIndexedS4(fail);
  verifyEffects(rejected,null,slot);verifyNoReload(rejected);assert.strictEqual(rejected.session,fail);
  const projected=projectPlainJSONIndexed(warm.session.state.mo,warm.session.state.mo.relations.get(warm.session.namespace.get("#")).target);
  const expected={...fragment,FullReportColumnsArray:[replacement,...fragment.FullReportColumnsArray.slice(1)]};
  assert.deepEqual(projected,expected);
  return {warm:localCounts(warm),rollback:localCounts(rejected),
    warmAdmission:admissionCounts(warm),rollbackAdmission:admissionCounts(rejected),comparisons:3};
}
