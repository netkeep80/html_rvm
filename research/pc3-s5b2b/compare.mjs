import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as candidate from "../pc2/a1-contextual-json.mjs";

export const pinnedReference=process.env.PC3_S5B2B_REFERENCE;
const reference=pinnedReference
  ?await import(pathToFileURL(resolve(pinnedReference,"research/pc2/a1-contextual-json.mjs")).href)
  :candidate;

// Map equality alone does not establish iteration order, which is observable
// by the reference projector, footprints and diagnostic precedence.
function order(s){
  const m=s.state.mo;
  return {N:[...m.nodes.keys()],P:[...m.relations.keys()],usedN:[...m.used.N],usedP:[...m.used.P],
    frames:[...s.state.frames.keys()],usedFrames:[...s.state.usedFrames],
    registry:[...s.registry.keys()],namespace:[...s.namespace.keys()],
    ...(s.numericTags?{numericTags:[...s.numericTags.keys()],registryTags:[...s.registryTags.keys()]}:{})};
}
export function compareIndexedS4(session,options={entry:"EXEC"}){
  const before=reference.snapshotPC2A1Session(session),beforeOrder=order(session);
  const expected=reference.executePC3S4(session,{...options,backend:"reference"});
  assert.equal(reference.snapshotPC2A1Session(session),before);
  assert.deepEqual(order(session),beforeOrder);
  const actual=candidate.executePC3S4(session,{...options,backend:"indexed"});
  const {backendAccounting,...observed}=actual;
  assert.ok(backendAccounting,"explicit indexed backend evidence required");
  assert.deepEqual(observed,expected);
  assert.equal(candidate.snapshotPC2A1Session(actual.session),reference.snapshotPC2A1Session(expected.session));
  assert.deepEqual(order(actual.session),order(expected.session));
  assert.equal(candidate.snapshotPC2A1Session(session),before);
  assert.deepEqual(order(session),beforeOrder);
  const c=backendAccounting.beforeCommit,m=c.mo;
  assert.equal(backendAccounting.backend,"indexed");
  assert.equal(backendAccounting.committedSnapshot,actual.diagnostic===null);
  assert.equal(backendAccounting.metadata.entryCopies,1);
  assert.equal(c.openSavepoints,0);assert.equal(c.frameJournalRecords,0);assert.equal(c.snapshots,0);
  assert.equal(m.openSavepoints,0);assert.equal(m.journalRecords,0);assert.equal(m.snapshots,0);
  assert.equal(m.fullClones,1);assert.equal(m.fullValidations,1);
  assert.equal(m.retainedRecordPreimages,0);assert.equal(m.retainedUsedPreimages,0);assert.equal(m.retainedRootPreimages,0);
  return actual;
}
