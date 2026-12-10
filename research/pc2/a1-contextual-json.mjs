import {
  Index,
  Key,
  N,
  P,
  cloneJSON,
  jsonEqual,
  executeMO,
  executeMOAtomically,
  sameEndpoint
} from "../../src/mo-core.js";
import { projectPlainJSON, projectPlainJSONIndexed } from "../../src/mo-json.js";
import { parseJSONSource } from "../../src/strict-json.js";
import {
  beginE1Transaction,
  createDuplet,
  createFrame,
  deserializeE1State,
  frameRoleSlot,
  serializeE1State,
  validateE1State,
  NATURAL_JSON_ROOT_SLOT,
  subjectivateNaturalJSON
} from "../pc1/e1-witness.mjs";

export const PC2_A1_ROOT_SOURCE_SLOT = NATURAL_JSON_ROOT_SLOT;
const ROLE_KEY = Object.freeze({ O: "$obj", R: "$rel", S: "$sub" });
const PC4_O_REF = "$objref";
const PC4_O_PROFILE = "obj-role-v1";
const PC4_ROLE_PROFILE = "role-forms-v1";
const PC4_REF_KEY = Object.freeze({ O: PC4_O_REF, R: "$relref", S: "$subref" });
const PC4_ROLE_DIAG = Object.freeze({ O: "OBJ", R: "REL", S: "SUB" });
const ROLE_NAME = Object.freeze({ ent: "E", obj: "O", rel: "R", sub: "S" });
const A1_ADMITTED_PRIMITIVES = new Set(["=", "add_entity"]);
const A2_ADMITTED_PRIMITIVES = new Set([
  "=", "add_entity", "is_string", "is_null", "where", "foreachobj", "ALIAS", "VIEW"
]);
const DEFAULT_EXECUTION_FUEL = 512;
const EXEC_PROFILE_A1 = "A1";
const EXEC_PROFILE_A2 = "A2_EXEC";
const EXEC_PROFILE_PC3 = "PC3_S1";
const EXEC_PROFILE_PC3_S2 = "PC3_S2";
const EXEC_PROFILE_PC3_S3 = "PC3_S3";
const EXEC_PROFILE_PC3_S4 = "PC3_S4";
const S6_CLOCK = "steady_clock/microseconds";
const S6B_PROFILE = "exceptions-output";
const S6B_TEXT_PROFILE = "exceptions-output-text";
const S6B_TEXT_PRIMITIVES = new Set(["tag","xml"]);
const S6B_TEXT_LIMIT = 1048576;
const S6B_PRIMITIVES = new Set(["throw","catch","print"]);
const isS3Family = profile => profile === EXEC_PROFILE_PC3_S3 || profile === EXEC_PROFILE_PC3_S4;
const isS2Family = profile => profile === EXEC_PROFILE_PC3_S2 || isS3Family(profile);
const isPC3 = profile => profile === EXEC_PROFILE_PC3 || isS2Family(profile);
const S3_PRIMITIVES = new Set(["*", "-", ":", "sqrt", "sum", "==", "!=", ">", "&&",
  "float", "is_number", "is_not_null", "size", "erase", "union", "json/null",
  "json/object", "sequence/integer", "string/join"]);
const isA2Family = profile => profile === EXEC_PROFILE_A2 || isPC3(profile);
const S2_CONDITIONALS = new Set(["then", "else", "if_rel_then_obj_else_sub"]);
const MATERIALIZATION_LIMIT = 4096;
const MAX_S5C_FUEL = 1048576;
const MAX_S5C_MATERIALIZATION = 262144;
// Cumulative budgets only. The existing per-coordinate/shape bounds remain
// MATERIALIZATION_LIMIT, including sequence, union and foreign growth grants.
function admitResourceProfile(value,backend){
  if(value===undefined)return {fuel:DEFAULT_EXECUTION_FUEL,materialization:MATERIALIZATION_LIMIT};
  if(backend!=="indexed")return null;
  try{
    if(!value||typeof value!=="object")return null;
    const proto=Object.getPrototypeOf(value);
    if(proto!==Object.prototype&&proto!==null)return null;
    const keys=Reflect.ownKeys(value);
    if(keys.length!==2||!keys.includes("fuel")||!keys.includes("materialization"))return null;
    const f=Object.getOwnPropertyDescriptor(value,"fuel"),m=Object.getOwnPropertyDescriptor(value,"materialization");
    if(!f||!m||!Object.hasOwn(f,"value")||!Object.hasOwn(m,"value"))return null;
    if(!Number.isSafeInteger(f.value)||f.value<1||f.value>MAX_S5C_FUEL||
       !Number.isSafeInteger(m.value)||m.value<1||m.value>MAX_S5C_MATERIALIZATION)return null;
    return {fuel:f.value,materialization:m.value};
  }catch{return null;}
}

export class PC2A1Reject extends Error {
  constructor(diagnostic, message = diagnostic) {
    super(message);
    this.name = "PC2A1Reject";
    this.diagnostic = diagnostic;
  }
}

function reject(diagnostic, message) {
  throw new PC2A1Reject(diagnostic, message);
}

function endpointCopy(endpoint) {
  return endpoint.sort === "N" ? N(endpoint.id) : P(endpoint.id);
}

function sortedObjectEntries(object) {
  return Object.keys(object).sort().map(key => [key, object[key]]);
}

function mapJSON(map) {
  return [...map.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, value]) => [key, cloneJSON(value)]);
}

function cloneSession(session) {
  return {state:deserializeE1State(serializeE1State(session.state)),...copySessionMetadata(session)};
}

function copySessionMetadata(session) {
  return {
    sourceRoot: endpointCopy(session.sourceRoot),
    registry: new Map(mapJSON(session.registry)),
    namespace: new Map([...session.namespace.entries()]),
    allocator: { ...session.allocator },
    host: { ...session.host },
    ...(session.numericTags ? {numericTags:new Map(session.numericTags), registryTags:new Map(mapJSON(session.registryTags))} : {})
  };
}

// A private, read-only view of the same E1 state; no general-purpose
// iterable Maps are exposed. All whole-store operations are explicit.
const EXECUTION_BACKEND=Symbol("indexed E1 execution");
function indexedStateView(backend){
  const valid=id=>typeof id==="string"&&id.length>0&&!id.includes("\0");
  const point=(sort,id)=>valid(id)?(sort==="N"?backend.readNode(id):backend.readRelation(id)):undefined;
  const map=sort=>({get:id=>point(sort,id),has:id=>point(sort,id)!==undefined});
  return {
    [EXECUTION_BACKEND]:backend,
    mo:{nodes:map("N"),relations:map("P"),
      used:{N:{has:id=>valid(id)&&backend.hasUsed(N(id))},P:{has:id=>valid(id)&&backend.hasUsed(P(id))}},
      get roots(){return backend.readRoots();}},
    frames:{get:id=>valid(id)?backend.readFrame(id):undefined},
    usedFrames:{has:id=>valid(id)&&backend.hasUsedFrame(id)}
  };
}
function canonicalEntryState(state){
  // Match the reference lossless round-trip's ordering, including stable ties,
  // but leave the one deep private carrier clone to beginE1Transaction.
  validateE1State(state);
  const ordered=m=>new Map([...m].sort(([a],[b])=>a.localeCompare(b)));
  return {mo:{nodes:ordered(state.mo.nodes),relations:ordered(state.mo.relations),
    roots:state.mo.roots,used:{N:new Set([...state.mo.used.N].sort()),P:new Set([...state.mo.used.P].sort())}},
    frames:ordered(state.frames),usedFrames:new Set([...state.usedFrames].sort())};
}
function beginIndexedSession(session){
  const backend=beginE1Transaction(canonicalEntryState(session.state));
  backend.prepareJSONAdmission();
  return {state:indexedStateView(backend),...copySessionMetadata(session),backend,
    metadataAccounting:{entryCopies:1,probeOverlays:0,probeWrites:0}};
}
// Existing dispatcher only uses get/has/set on side maps. Parent values are
// immutable observations: every actual value write goes to this local overlay.
class ProbeMap {
  #parent;#local=new Map();#counts;
  constructor(parent,counts){this.#parent=parent;this.#counts=counts;counts.probeOverlays++;}
  has(key){return this.#local.has(key)||this.#parent.has(key);}
  get(key){return this.#local.has(key)?this.#local.get(key):this.#parent.get(key);}
  set(key,value){this.#local.set(key,value);this.#counts.probeWrites++;return this;}
}
function indexedProbeSession(tx){
  const layer=m=>new ProbeMap(m,tx.metadataAccounting);
  return {state:tx.state,sourceRoot:endpointCopy(tx.sourceRoot),backend:tx.backend,
    metadataAccounting:tx.metadataAccounting,registry:layer(tx.registry),namespace:layer(tx.namespace),
    allocator:{...tx.allocator},host:{...tx.host},
    ...(tx.numericTags?{numericTags:layer(tx.numericTags),registryTags:layer(tx.registryTags)}:{})};
}
function indexedAccounting(tx,committedSnapshot){
  return tx.backend?{backendAccounting:{backend:"indexed",beforeCommit:tx.backend.accounting(),
    metadata:{...tx.metadataAccounting},committedSnapshot}}:{};
}
function committedSession(tx) {
  return {
    state: tx.backend?tx.backend.finish():tx.state,
    sourceRoot: endpointCopy(tx.sourceRoot),
    registry: new Map(mapJSON(tx.registry)),
    namespace: new Map([...tx.namespace.entries()]),
    allocator: { ...tx.allocator },
    host: { ...tx.host },
    ...(tx.numericTags ? {numericTags:new Map(tx.numericTags), registryTags:new Map(mapJSON(tx.registryTags))} : {})
  };
}

function cloneCapability(capability) {
  if (!capability) return null;
  return {
    ...capability,
    ownedP: new Set(capability.ownedP ?? []),
    ownedN: new Set(capability.ownedN ?? []),
    forbiddenReadP: new Set(capability.forbiddenReadP ?? []),
    forbiddenReadN: new Set(capability.forbiddenReadN ?? [])
  };
}

function beginTransaction(session, { profile = EXEC_PROFILE_A1, backend = "reference", resources={fuel:DEFAULT_EXECUTION_FUEL,materialization:MATERIALIZATION_LIMIT} } = {}) {
  const tx = {
    ...(backend==="indexed"?beginIndexedSession(session):cloneSession(session)),
    attemptedTrace: [],
    readDependencies: [],
    profile,
    capability: null,
    ...(profile === EXEC_PROFILE_PC3_S4 ? {shapeDependencies:[]} : {})
  };
  if (isA2Family(profile)) tx.executionBudget = { remaining: resources.fuel, limit:resources.fuel,
    ...(resources.timed ? {timed:true,countOperations:resources.countOperations,operations:0} : {}),
    ...(profile === EXEC_PROFILE_PC3_S4 ? {probeFuel:0,probeMaterialized:0} : {}) };
  else tx.executionFuel = DEFAULT_EXECUTION_FUEL;
  if (isPC3(profile)){tx.materializationLimit=resources.materialization;tx.materializationRemaining=resources.materialization;}
  return tx;
}

function beginProbeTransaction(tx) {
  const probe = {
    ...(tx.backend?indexedProbeSession(tx):cloneSession(tx)),
    attemptedTrace: [],
    readDependencies: [],
    profile: tx.profile ?? EXEC_PROFILE_A1,
    capability: cloneCapability(tx.capability),
    ...(tx.profile === EXEC_PROFILE_PC3_S4 ? {growthGrant: tx.growthGrant, multiHDepth: (tx.multiHDepth ?? 0) + 1, shapeDependencies:[], isProbe:true} : {})
  };
  if (tx.clockProfile) {probe.clockProfile=tx.clockProfile;probe.clockRead=tx.clockRead;}
  if(tx.s6bProfile)probe.s6bProfile=tx.s6bProfile;
  if(tx.pc4Profile)probe.pc4Profile=tx.pc4Profile;
  if (tx.executionBudget) probe.executionBudget = tx.executionBudget;
  else probe.executionFuel = tx.executionFuel;
  if (isPC3(tx.profile)){probe.materializationLimit=tx.materializationLimit;probe.materializationRemaining=tx.materializationRemaining;}
  return probe;
}

function record(tx, event) {
  tx.attemptedTrace.push(cloneJSON(event));
}

function requireRelation(state, slot) {
  if (!slot || slot.sort !== "P") reject("INVALID_SLOT");
  const relation = state.mo.relations.get(slot.id);
  if (!relation) reject("MISSING_SLOT");
  if (!relation.bound) reject("UNBOUND_SLOT");
  return relation;
}

// Semantic reads, not implementation-wide validation scans. Keep this ledger
// separate from committed/attempted operation traces and from the persistent state.
// S4 ledgers are proof-local. Probes retain the entire branch observation;
// nested actual captures must remain visible to the enclosing proof.
function dependencyCaptureActive(tx) {
  return tx.profile!==EXEC_PROFILE_PC3_S4 || tx.isProbe || (tx.dependencyCaptureDepth??0)>0;
}
function captureDependencies(tx, fn, enabled=true) {
  if(!enabled || tx.profile!==EXEC_PROFILE_PC3_S4 || tx.isProbe)return fn();
  const depth=tx.dependencyCaptureDepth??0;
  const readStart=tx.readDependencies.length,shapeStart=tx.shapeDependencies.length;
  tx.dependencyCaptureDepth=depth+1;
  try{return fn();}
  finally{
    tx.dependencyCaptureDepth=depth;
    if(depth===0){tx.readDependencies.length=readStart;tx.shapeDependencies.length=shapeStart;}
  }
}
function observeReads(tx, ids) {
  if(!dependencyCaptureActive(tx))return;
  for (const id of ids) tx.readDependencies.push(id);
}

// Whole-owner shape and individual membership are distinct from P binding
// reads. Keep this ledger local to the transaction/probe.
function observeShape(tx, owner, label = null) {
  if (!tx.shapeDependencies || owner.sort !== "N" || !dependencyCaptureActive(tx)) return;
  tx.shapeDependencies.push(JSON.stringify(label ? [owner.id,label.kind,label.value] : [owner.id]));
}

function guardCapabilityRead(context, slot, relation) {
  if (!context.capability) return;
  if (context.capability.forbiddenReadP?.has(slot.id)) reject("ITERATOR_UNPROVEN_EFFECT");
  if (relation.target.sort === "N" && context.capability.forbiddenReadN?.has(relation.target.id)) {
    reject("ITERATOR_UNPROVEN_EFFECT");
  }
}

function readRelation(tx, slot) {
  const relation = requireRelation(tx.state, slot);
  guardCapabilityRead(tx, slot, relation);
  observeReads(tx, [slot.id]);
  return relation;
}

// Use the existing JSON projector as the sole value authority. On success,
// collect every structural P traversed by that projection, by identity.
// Rebinding any such P may change the projected value. Shared N descendants
// are visited once for the footprint (the projector retains its own semantics).
function projectValue(tx, endpoint, admissionOnly = false) {
  if (isS2Family(tx.profile) && tx.capability?.forbiddenReadN.has(endpoint.id))
    reject("ITERATOR_UNPROVEN_EFFECT");
  const value = projectStateJSON(tx.state, endpoint);
  // S4 container admission is not a program read of descendant values.
  // Full projection still rejects malformed JSON. The caller observes the
  // selected coordinate/shape and guards the actual root/member bindings.
  if (admissionOnly) return value;
  const outgoing = tx.backend?null:new Map();
  if(outgoing)for (const [id, relation] of tx.state.mo.relations) {
    if (relation.owner.sort !== "N" ||
        (relation.label.kind !== "key" && relation.label.kind !== "index")) continue;
    const key = relation.owner.id;
    if (!outgoing.has(key)) outgoing.set(key, []);
    outgoing.get(key).push([id, relation]);
  }
  const pending = [endpoint.id];
  const seen = new Set();
  while (pending.length) {
    const node = pending.pop();
    if (seen.has(node)) continue;
    seen.add(node);
    if (!admissionOnly) observeShape(tx,N(node));
    for (const [id, relation] of outgoing?(outgoing.get(node)??[]):structuralRelations(tx.state,N(node))) {
      if (isS2Family(tx.profile)) guardCapabilityRead(tx, P(id), relation);
      if (!admissionOnly) observeReads(tx, [id]);
      // A successful projection already established bound N targets.
      pending.push(relation.target.id);
    }
  }
  return value;
}

function projectStateJSON(state,endpoint){
  const backend=state[EXECUTION_BACKEND];
  return backend?backend.projectPlainJSON(endpoint):projectPlainJSON(state.mo,endpoint);
}
function roleSlot(state,frameId,role){
  const backend=state[EXECUTION_BACKEND];
  return backend?backend.frameRoleSlot(frameId,role):frameRoleSlot(state,frameId,role);
}
function incomingRelations(state,endpoint){
  const backend=state[EXECUTION_BACKEND];
  return backend?backend.incoming(endpoint):[...state.mo.relations].filter(([,r])=>r.bound&&sameEndpoint(r.target,endpoint));
}
function hasActiveRole(state,id){
  const backend=state[EXECUTION_BACKEND];
  return backend?backend.roleOccurrences(id).length>0:[...state.frames.values()].some(frame=>Object.values(frame.roles).includes(id));
}

function frameRecord(state, frameId) {
  const frame = state.frames.get(frameId);
  if (!frame) reject("MISSING_FRAME");
  return frame;
}

function canonicalSourceRootFromState(state) {
  if (!Array.isArray(state.mo.roots) || state.mo.roots.length < 1) reject("SOURCE_ROOT_MISSING");
  const root = state.mo.roots[0];
  const anchor = state.mo.relations.get(PC2_A1_ROOT_SOURCE_SLOT);
  if (!anchor || !anchor.bound || !sameEndpoint(anchor.target, root)) reject("SOURCE_ROOT_INCOHERENT");
  return endpointCopy(root);
}

function assertCanonicalSourceRoot(txOrSession) {
  const root = canonicalSourceRootFromState(txOrSession.state);
  if (!sameEndpoint(root, txOrSession.sourceRoot)) reject("SOURCE_ROOT_INCOHERENT");
  return root;
}

function freshNode(tx) {
  while (tx.state.mo.used.N.has(`pc2:N:${tx.allocator.N}`)) tx.allocator.N += 1;
  return `pc2:N:${tx.allocator.N++}`;
}

function freshRelation(tx) {
  while (tx.state.mo.used.P.has(`pc2:P:${tx.allocator.P}`)) tx.allocator.P += 1;
  return `pc2:P:${tx.allocator.P++}`;
}

function freshFrame(tx) {
  while (tx.state.usedFrames.has(`pc2:F:${tx.allocator.F}`)) tx.allocator.F += 1;
  return `pc2:F:${tx.allocator.F++}`;
}

function nodeAction(id, value) {
  if (value === null) return { op: "createNode", id, kind: "null", payload: null };
  if (typeof value === "boolean") return { op: "createNode", id, kind: "boolean", payload: value };
  if (typeof value === "number" && Number.isFinite(value)) return { op: "createNode", id, kind: "number", payload: value };
  if (typeof value === "string") return { op: "createNode", id, kind: "string", payload: value };
  if (Array.isArray(value)) return { op: "createNode", id, kind: "array" };
  if (value && typeof value === "object" &&
      (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
    return { op: "createNode", id, kind: "object" };
  }
  reject("INVALID_JSON_VALUE");
}

function capabilityShadow(tx) {
  if (!tx.capability) return null;
  return {
    ownedP: new Set(tx.capability.ownedP),
    ownedN: new Set(tx.capability.ownedN)
  };
}

function authorizeCapabilityAction(tx, action, shadow) {
  if (!tx.capability) return;
  if (action.op === "createNode") {
    shadow.ownedN.add(action.id);
    return;
  }
  if (action.op === "createRelation") {
    const ownerAllowed = action.owner?.sort === "N"
      ? shadow.ownedN.has(action.owner.id)
      : action.owner?.sort === "P" && shadow.ownedP.has(action.owner.id);
    if (!ownerAllowed) reject("ITERATOR_FOREIGN_WRITE");
    shadow.ownedP.add(action.id);
    return;
  }
  if (action.op === "rebindRelation" || action.op === "unbindRelation" || action.op === "deleteRelation") {
    if (!shadow.ownedP.has(action.id)) reject("ITERATOR_FOREIGN_WRITE");
    return;
  }
  reject("ITERATOR_UNPROVEN_EFFECT");
}

function commitCapabilityShadow(tx, shadow) {
  if (!tx.capability || !shadow) return;
  tx.capability.ownedP = shadow.ownedP;
  tx.capability.ownedN = shadow.ownedN;
}

// The only exception to item ownership is a validated batch of new null/index
// pairs for a pre-admitted exact foreign array binding. Never transfer their
// identities into ownedP/ownedN, or grant access to the foreign owner.
function authorizeGrantedGrowth(tx, actions, grant) {
  if (tx.profile !== EXEC_PROFILE_PC3_S4 || !tx.capability ||
      tx.capability.growthGrant !== grant || tx.multiHDepth)
    reject("ITERATOR_FOREIGN_WRITE");
  const owner = N(grant.owner);
  const relation = requireRelation(tx.state, P(grant.slot));
  if (!sameEndpoint(relation.target, owner)) reject("GET_GROWTH_GRANT_INVALID");
  const start = arrayMembers(tx.state, owner).length;
  if (!actions.length || actions.length % 2 !== 0 ||
      start + actions.length / 2 > MATERIALIZATION_LIMIT) reject("GET_GROWTH_GRANT_INVALID");
  for (let i = 0; i < actions.length; i += 2) {
    const n = actions[i], p = actions[i+1];
    if (n.op !== "createNode" || n.kind !== "null" || n.payload !== null ||
        p.op !== "createRelation" || !sameEndpoint(p.owner,owner) ||
        p.label.kind !== "index" || p.label.value !== start+i/2 ||
        !sameEndpoint(p.target,N(n.id)) || tx.state.mo.used.N.has(n.id) ||
        tx.state.mo.used.P.has(p.id)) reject("GET_GROWTH_GRANT_INVALID");
  }
}

function admittedIndexed(result){
  if(result.admission!=="ADMITTED")throw new Error("INDEXED_BACKEND_REFUSED_ACTION");
  return result;
}
// The reference logs the R0 receipt before checking final E1 validity.
// Keep that receipt exact even if the private joint transaction rewinds.
function runtimeMOReceipt(result){
  return result.boundary==="E1"?{status:"OK",diagnostic:null}:result.outcome;
}
function applyAtomicMO(tx, actions, kind, foreignGrant = null) {
  const shadow = foreignGrant ? null : capabilityShadow(tx);
  if (foreignGrant) authorizeGrantedGrowth(tx, actions, foreignGrant);
  else if (shadow) for (const action of actions) authorizeCapabilityAction(tx, action, shadow);
  const result = tx.backend?admittedIndexed(tx.backend.applyBatch(actions)):executeMOAtomically(tx.state.mo, actions);
  const receipt=runtimeMOReceipt(result);
  record(tx, { op: kind, actions: actions.map(action => ({ ...action })), status: receipt.status, diagnostic: receipt.diagnostic });
  if (receipt.status !== "OK") reject(receipt.diagnostic ?? "MO_REJECT");
  if(!tx.backend)tx.state = { ...tx.state, mo: result.state };
  commitCapabilityShadow(tx, shadow);
  if(result.boundary==="E1")reject(result.outcome.diagnostic);
  if(!tx.backend)validateE1State(tx.state);
  assertCanonicalSourceRoot(tx);
  return result;
}

function applyOneMO(tx, action, kind) {
  const shadow = capabilityShadow(tx);
  if (shadow) authorizeCapabilityAction(tx, action, shadow);
  const result = tx.backend?admittedIndexed(tx.backend.apply(action)):executeMO(tx.state.mo, action);
  const receipt=runtimeMOReceipt(result);
  record(tx, { op: kind, action: { ...action }, status: receipt.status, diagnostic: receipt.diagnostic });
  if (receipt.status !== "OK") reject(receipt.diagnostic ?? "MO_REJECT");
  if(!tx.backend)tx.state = { ...tx.state, mo: result.state };
  commitCapabilityShadow(tx, shadow);
  if(result.boundary==="E1")reject(result.outcome.diagnostic);
  if(!tx.backend)validateE1State(tx.state);
  assertCanonicalSourceRoot(tx);
  return result;
}

function planJSONSubtree(tx, input, tags) {
  const value = cloneJSON(input);
  const actions = [], numeric = [];
  function build(current, path = []) {
    const id = freshNode(tx);
    actions.push(nodeAction(id, current));
    if (tx.numericTags && typeof current === "number") {
      const tag = tags ? tags.get(JSON.stringify(path)) : defaultNumericTag(current);
      checkNumericTag(current, tag);
      numeric.push([id,tag]);
    }
    if (Array.isArray(current)) {
      current.forEach((child, index) => {
        const childId = build(child,[...path,index]);
        actions.push({ op: "createRelation", id: freshRelation(tx), owner: N(id), label: Index(index), target: N(childId) });
      });
    } else if (current && typeof current === "object") {
      for (const [key, child] of sortedObjectEntries(current)) {
        const childId = build(child,[...path,key]);
        actions.push({ op: "createRelation", id: freshRelation(tx), owner: N(id), label: Key(key), target: N(childId) });
      }
    }
    return id;
  }
  const rootId = build(value);
  return { actions, root: N(rootId), numeric };
}

function appendJSON(tx, value, label = "append-json", tags) {
  const plan = planJSONSubtree(tx, value, tags);
  applyAtomicMO(tx, plan.actions, label);
  if (tx.numericTags) for (const [id,tag] of plan.numeric) tx.numericTags.set(id,tag);
  return plan.root;
}

function createRuntimeSlot(tx, initial, kind = "runtime-slot") {
  // Kernel-only scratch allocation; never grants access to the source root.
  const textScratch=kind==="s6b-text-scratch"&&tx.s6bProfile===S6B_TEXT_PROFILE;
  if (tx.capability && !(isS2Family(tx.profile) && kind === "where-bool-slot") &&
      !(textScratch&&initial.sort==="N"&&tx.capability.ownedN.has(initial.id)))
    reject("ITERATOR_UNPROVEN_EFFECT");
  const id = freshRelation(tx);
  const args={id,begin:canonicalSourceRootFromState(tx.state),end:initial};
  const created=tx.backend?admittedIndexed(tx.backend.createDuplet(args)):createDuplet(tx.state,args);
  record(tx, { op: kind, id, status: created.outcome.status, diagnostic: created.outcome.diagnostic,
    ...(tx.profile === EXEC_PROFILE_PC3_S4 ? {initial: endpointCopy(initial)} : {}) });
  if (created.outcome.status !== "OK") reject(created.outcome.diagnostic ?? "RUNTIME_SLOT_CREATE");
  if(!tx.backend)tx.state = created.state;
  if(textScratch&&tx.capability)tx.capability.ownedP.add(id);
  assertCanonicalSourceRoot(tx);
  return P(id);
}

function createFrameTx(tx, roles, parent, kind) {
  const id = freshFrame(tx);
  const args={id,parent,...roles};
  const created=tx.backend?tx.backend.createFrame(args):createFrame(tx.state,args);
  record(tx, { op: kind, id, parent, roles: { ...roles }, status: created.outcome.status, diagnostic: created.outcome.diagnostic });
  if (created.outcome.status !== "OK") reject(created.outcome.diagnostic ?? "FRAME_CREATE_FAILED");
  if(!tx.backend)tx.state = created.state;
  assertCanonicalSourceRoot(tx);
  return id;
}

// S4 separates execution history from live frame references. The used-ID
// set is deliberately retained; createFrame still enforces no resurrection.
function retireFrameTx(tx, id) {
  if (tx.profile !== EXEC_PROFILE_PC3_S4) return;
  if(tx.backend){
    const retired=tx.backend.retireFrame(id);
    if(retired.outcome.status!=="OK")reject(retired.outcome.diagnostic);
    record(tx,retired.trace[0]);
    assertCanonicalSourceRoot(tx);
    return;
  }
  const frame = frameRecord(tx.state, id);
  if ([...tx.state.frames.values()].some(child => child.parent === id))
    reject("FRAME_ACTIVE_CHILD");
  const frames = new Map(tx.state.frames);
  frames.delete(id);
  const next = { ...tx.state, frames };
  validateE1State(next);
  tx.state = next;
  record(tx, { op: "frame-exit", id, parent: frame.parent, roles: { ...frame.roles }, status: "OK" });
  assertCanonicalSourceRoot(tx);
}

// Preserve existing successful retirement. Opt-in S6b also unwinds language
// exceptions so a caught exception cannot leave a live execution context.
function executeRetiringFrame(tx,id,fn){
  if(tx.s6bProfile){try{return fn();}finally{retireFrameTx(tx,id);}}
  const result=fn();retireFrameTx(tx,id);return result;
}
function structuralRelations(state, owner) {
  const backend=state[EXECUTION_BACKEND];
  if(backend)return backend.outgoing(owner).filter(([,r])=>r.label.kind==="key"||r.label.kind==="index");
  const out = [];
  for (const [id, relation] of state.mo.relations) {
    if (!sameEndpoint(relation.owner, owner)) continue;
    if (relation.label.kind === "key" || relation.label.kind === "index") out.push([id, relation]);
  }
  return out;
}

function objectMembers(tx, slot) {
  const state = tx.state;
  const relation = readRelation(tx, slot);
  if (relation.target.sort !== "N") reject("ENTITY_OBJECT_REQUIRED");
  const node = state.mo.nodes.get(relation.target.id);
  if (!node || node.kind !== "object") reject("ENTITY_OBJECT_REQUIRED");
  const members = new Map();
  observeShape(tx,relation.target);
  for (const [id, member] of structuralRelations(state, relation.target)) {
    if (isS2Family(tx.profile)) guardCapabilityRead(tx, P(id), member);
    if (member.label.kind !== "key") reject("ENTITY_OBJECT_KEY_REQUIRED");
    if (members.has(member.label.value)) reject("DUPLICATE_SOURCE_KEY");
    members.set(member.label.value, P(id));
  }
  return { node: relation.target, members };
}

function arrayMembers(state, endpoint) {
  if (endpoint.sort !== "N") reject("ARRAY_REQUIRED");
  const node = state.mo.nodes.get(endpoint.id);
  if (!node || node.kind !== "array") reject("ARRAY_REQUIRED");
  const entries = structuralRelations(state, endpoint)
    .filter(([, relation]) => relation.label.kind === "index")
    .sort((a, b) => a[1].label.value - b[1].label.value);
  if (entries.some(([, relation], index) => relation.label.value !== index)) reject("SPARSE_ARRAY");
  return entries.map(([id]) => P(id));
}

function decodePointerToken(token) {
  if (/~(?:[^01]|$)/.test(token)) reject("INVALID_CONTEXT_PATH");
  return token.replace(/~1/g, "/").replace(/~0/g, "~");
}

function parseAddress(address) {
  if (typeof address !== "string" || address.length === 0) reject("INVALID_CONTEXT_PATH");
  const slash = address.indexOf("/");
  const rootToken = slash < 0 ? address : address.slice(0, slash);
  const tail = slash < 0 ? [] : address.slice(slash + 1).split("/").map(decodePointerToken);
  const pronoun = /^(\$+)(ent|obj|rel|sub)$/.exec(rootToken);
  if (pronoun) {
    return { kind: "context", depth: pronoun[1].length - 1, role: ROLE_NAME[pronoun[2]], rootToken, segments: tail };
  }
  if (rootToken.startsWith("$")) reject("INVALID_CONTEXT_ROOT");
  if (!rootToken) reject("INVALID_CONTEXT_ROOT");
  return { kind: "global", name: rootToken, rootToken, segments: tail };
}

function rootSlotForParsed(context, frameId, parsed) {
  let slot;
  if (parsed.kind === "global") {
    const id = context.namespace.get(parsed.name);
    if (!id) reject("GLOBAL_NOT_LOADED");
    slot = P(id);
  } else {
    let frame = frameRecord(context.state, frameId);
    for (let i = 0; i < parsed.depth; i += 1) {
      if (frame.parent === null) reject("MISSING_PARENT_CONTEXT");
      frame = frameRecord(context.state, frame.parent);
    }
    slot = P(frame.roles[parsed.role]);
  }
  const relation = requireRelation(context.state, slot);
  guardCapabilityRead(context, slot, relation);
  return slot;
}

function labelForOwner(state, owner, segment) {
  if (owner.sort === "N") {
    const node = state.mo.nodes.get(owner.id);
    if (node?.kind === "array") {
      if (!/^(0|[1-9][0-9]*)$/.test(segment)) reject("INVALID_ARRAY_INDEX");
      const index = Number(segment);
      if (!Number.isSafeInteger(index)) reject("INVALID_ARRAY_INDEX");
      return Index(index);
    }
  }
  return Key(segment);
}

function matchingMemberRelations(state, owner, label) {
  const backend=state[EXECUTION_BACKEND];
  if(backend)return backend.atCoordinate(owner,label);
  return [...state.mo.relations.entries()].filter(([, relation]) =>
    sameEndpoint(relation.owner, owner) &&
    relation.label.kind === label.kind &&
    relation.label.value === label.value);
}

function resolveParsedExisting(context, frameId, parsed) {
  let slot = rootSlotForParsed(context, frameId, parsed);
  const readSlots = [slot.id];
  for (const segment of parsed.segments) {
    const relation = requireRelation(context.state, slot);
    const owner = endpointCopy(relation.target);
    const label = labelForOwner(context.state, owner, segment);
    observeShape(context,owner,label);
    const matches = matchingMemberRelations(context.state, owner, label);
    if (matches.length === 0) reject("MISSING_CONTEXT_PATH");
    if (matches.length !== 1) reject("AMBIGUOUS_CONTEXT_PATH");
    const [id, member] = matches[0];
    if (!member.bound) reject("UNBOUND_SLOT");
    slot = P(id);
    guardCapabilityRead(context, slot, member);
    readSlots.push(id);
  }
  return { slot, readSlots, parsed };
}

export function resolveExistingPC2A1(context, frameId, address) {
  return resolveParsedExisting(context, frameId, parseAddress(address));
}

function stageLoadNamespace(tx, name) {
  if (tx.namespace.has(name)) {
    record(tx, { op: "host.cache-hit", name, slot: tx.namespace.get(name) });
    return P(tx.namespace.get(name));
  }
  if (tx.capability) reject("ITERATOR_UNPROVEN_EFFECT");
  if (!tx.registry.has(name)) {
    record(tx, { op: "host.load", name, status: "REJECT", diagnostic: "GLOBAL_NOT_FOUND" });
    reject("GLOBAL_NOT_FOUND");
  }
  const endpoint = appendJSON(tx, tx.registry.get(name), `host-load:${name}:embed`, tx.numericTags ? new Map(tx.registryTags.get(name)) : undefined);
  const id = freshRelation(tx);
  const args={id,begin:canonicalSourceRootFromState(tx.state),end:endpoint};
  const created=tx.backend?admittedIndexed(tx.backend.createDuplet(args)):createDuplet(tx.state,args);
  record(tx, { op: "host.load", name, slot: id, status: created.outcome.status, diagnostic: created.outcome.diagnostic });
  if (created.outcome.status !== "OK") reject(created.outcome.diagnostic ?? "GLOBAL_LOAD_SLOT");
  if(!tx.backend)tx.state = created.state;
  tx.namespace.set(name, id);
  assertCanonicalSourceRoot(tx);
  return P(id);
}

function resolveWithLoad(tx, frameId, address) {
  const parsed = parseAddress(address);
  try {
    if (parsed.kind === "global") stageLoadNamespace(tx, parsed.name);
    const resolved = resolveParsedExisting(tx, frameId, parsed);
    observeReads(tx, resolved.readSlots);
    record(tx, { op: "resolve", frame: frameId, address, slot: resolved.slot.id, readSlots: resolved.readSlots, status: "OK" });
    return resolved;
  } catch (error) {
    if (error?.diagnostic) {
      record(tx, { op: "resolve", frame: frameId, address, status: "REJECT", diagnostic: error.diagnostic });
    }
    throw error;
  }
}

function createNullMember(tx, owner, label) {
  const nullEndpoint = appendJSON(tx, null, "lvalue-null");
  const id = freshRelation(tx);
  applyOneMO(tx, { op: "createRelation", id, owner, label, target: nullEndpoint }, "lvalue-member");
  return P(id);
}

function guardedRebind(tx, slot, target, reason) {
  if (slot.id === PC2_A1_ROOT_SOURCE_SLOT) {
    record(tx, { op: "protected-root-guard", slot: slot.id, reason, status: "REJECT", diagnostic: "PROTECTED_SOURCE_ROOT" });
    reject("PROTECTED_SOURCE_ROOT");
  }
  applyOneMO(tx, { op: "rebindRelation", id: slot.id, target }, reason);
  assertCanonicalSourceRoot(tx);
}

// S1: one bounded materialization path, on live MO identities.
function pc3IndexToken(token) {
  if (!/^(0|[1-9][0-9]*)$/.test(token) || !Number.isSafeInteger(Number(token))) reject("INVALID_ARRAY_INDEX");
  return Number(token);
}

function pc3UniqueOwner(tx, slot, owner, ancestor = false) {
  if (!ancestor && tx.capability && !tx.capability.ownedN.has(owner.id)) reject("ITERATOR_FOREIGN_WRITE");
  const incoming = incomingRelations(tx.state,owner).map(([,r])=>r);
  if (incoming.length !== 1) reject("PC3_MATERIALIZATION_OVERLAP");
  return incoming[0];
}

// Follow structural ownership, not the lexical address used to reach S.
// A get reached through a context role still has the same structural ancestors.
function pc3UniqueStructuralAncestry(tx, slot, owner, initialIsAncestor = false) {
  const seen = new Set([owner.id]);
  let incoming = pc3UniqueOwner(tx, slot, owner, initialIsAncestor);
  while (incoming.owner.sort === "N" &&
      (incoming.label.kind === "key" || incoming.label.kind === "index")) {
    const parent = incoming.owner;
    if (seen.has(parent.id)) reject("PC3_MATERIALIZATION_OVERLAP");
    seen.add(parent.id);
    incoming = pc3UniqueOwner(tx, slot, parent, true);
  }
}

function pc3Reserve(tx, count) {
  if (count > tx.materializationRemaining) reject("MATERIALIZATION_LIMIT");
  tx.materializationRemaining -= count;
  if (tx.profile === EXEC_PROFILE_PC3_S4 && tx.isProbe) tx.executionBudget.probeMaterialized += count;
}

function pc3Materialize(tx, slot, label, ancestors = [], getOnly = false) {
  const owner = readRelation(tx, slot).target;
  // R5: positive structural admission is independent of descendant read
  // capabilities (R3). readRelation above guards the actual root; the
  // selected member below is guarded too. Failed proofs still use the
  // original full projection and preserve diagnostic precedence.
  const admission=tx.backend&&tx.profile===EXEC_PROFILE_PC3_S4
    ?tx.backend.readJSONAdmission(owner):null;
  const value=admission?undefined:projectValue(tx,owner,tx.profile===EXEC_PROFILE_PC3_S4);
  const array=admission?admission.kind==="array":Array.isArray(value);
  const object=admission?admission.kind==="object":value!==null&&typeof value==="object"&&!array;
  const length=array?(admission?admission.length:value.length):null;
  observeShape(tx,owner,label);
  if (array) observeShape(tx,owner);
  if (!array && !object) reject("GET_CONTAINER_REQUIRED");
  if (array !== (label.kind === "index")) reject("GET_KEY_TYPE");
  const matches = matchingMemberRelations(tx.state, owner, label);
  if (matches.length > 1) reject("AMBIGUOUS_CONTEXT_PATH");
  if (matches.length === 1) {
    const member = P(matches[0][0]);
    readRelation(tx, member);
    return member;
  }
  if (array && label.value >= MATERIALIZATION_LIMIT) reject("MATERIALIZATION_LIMIT");
  const candidate = tx.capability?.growthGrant;
  const grant = getOnly && array && tx.profile === EXEC_PROFILE_PC3_S4 &&
    !tx.multiHDepth && candidate?.slot === slot.id && candidate.owner === owner.id &&
    !tx.capability.ownedN.has(owner.id) ? candidate : null;
  pc3UniqueStructuralAncestry(tx, slot, owner, grant !== null);
  for (const ancestor of ancestors) {
    const target = readRelation(tx, ancestor).target;
    pc3UniqueOwner(tx, ancestor, target, true);
  }
  const labels = array
    ? Array.from({length: label.value + 1 - length}, (_, i) => Index(length + i))
    : [label];
  pc3Reserve(tx, labels.length);
  const actions = [];
  let member;
  for (const coordinate of labels) {
    const n = freshNode(tx), p = freshRelation(tx);
    actions.push(nodeAction(n, null), {op:"createRelation", id:p, owner: endpointCopy(owner), label:coordinate, target:N(n)});
    member = P(p);
  }
  applyAtomicMO(tx, actions, grant ? "pc3-get-granted-growth" : "pc3-materialize", grant);
  if (grant) record(tx, {op:"get-growth-use", slot:grant.slot, owner:grant.owner,
    iterator:grant.iterator, from:length, to:label.value, status:"OK"});
  return member;
}

function pc3Promote(tx, slot, token, ancestors) {
  const canonical = /^(0|[1-9][0-9]*)$/.test(token);
  if (!canonical && /^[\t\n\v\f\r ]*[+-]?[0-9]/.test(token)) reject("INVALID_ARRAY_INDEX");
  const label = canonical ? Index(pc3IndexToken(token)) : Key(token);
  const count = canonical ? label.value + 1 : 1;
  if (count > MATERIALIZATION_LIMIT || count > tx.materializationRemaining) reject("MATERIALIZATION_LIMIT");
  if (slot.id === PC2_A1_ROOT_SOURCE_SLOT) reject("PROTECTED_SOURCE_ROOT");
  if (tx.capability && !tx.capability.ownedP.has(slot.id)) reject("ITERATOR_FOREIGN_WRITE");
  const owner = readRelation(tx, slot).target;
  projectValue(tx, owner);
  if (incomingRelations(tx.state,owner).length !== 1)
    reject("PC3_MATERIALIZATION_OVERLAP");
  for (const ancestor of ancestors) pc3UniqueOwner(tx, ancestor, readRelation(tx, ancestor).target, true);
  guardedRebind(tx, slot, appendJSON(tx, canonical ? [] : {}, "pc3-promote-value"), "pc3-materialize");
  return label;
}

function primitiveGetPC3(tx, frameId) {
  const O = roleSlot(tx.state, frameId, "O");
  const R = roleSlot(tx.state, frameId, "R");
  const S = roleSlot(tx.state, frameId, "S");
  const key = projectValue(tx, readRelation(tx, O).target);
  const owner = readRelation(tx, S).target;
  const value = projectValue(tx, owner);
  let label;
  if (Array.isArray(value)) {
    if (!Number.isSafeInteger(key) || key < 0) reject("INVALID_ARRAY_INDEX");
    label = Index(key);
  } else if (value !== null && typeof value === "object") {
    if (typeof key !== "string") reject("GET_KEY_TYPE");
    label = Key(key);
  } else reject("GET_CONTAINER_REQUIRED");
  // R must not overwrite S or a member of S even on an existing lookup.
  const sc = collectStructuralClosure(tx, S);
  const rc = collectStructuralClosure(tx, R);
  if (setIntersects(sc.P, rc.P) || compoundIntersection(tx, sc.N, rc.N))
    reject("PC3_MATERIALIZATION_OVERLAP");
  if (!matchingMemberRelations(tx.state, owner, label).length) {
    const oc = collectStructuralClosure(tx, O);
    if (setIntersects(sc.P, oc.P) || compoundIntersection(tx, sc.N, oc.N))
      reject("PC3_MATERIALIZATION_OVERLAP");
  }
  const member = pc3Materialize(tx, S, label, [], true);
  copySlots(tx, member, R, frameId);
}

function planOneLValue(tx, frameId, address) {
  const parsed = parseAddress(address);
  if (parsed.kind === "global" && !tx.namespace.has(parsed.name)) stageLoadNamespace(tx, parsed.name);
  let slot = rootSlotForParsed(tx, frameId, parsed);
  const pathSlots = [slot.id];

  for (const segment of parsed.segments) {
    if (isPC3(tx.profile)) {
      const relation = readRelation(tx, slot);
      const node = relation.target.sort === "N" && tx.state.mo.nodes.get(relation.target.id);
      if (!node) reject("NON_MATERIALIZABLE_OWNER");
      const ancestors = pathSlots.slice(0,-1).map(P);
      let label;
      if (node.kind === "null") label = pc3Promote(tx, slot, segment, ancestors);
      else if (node.kind === "array") label = Index(pc3IndexToken(segment));
      else if (node.kind === "object") label = Key(segment);
      else reject("NON_MATERIALIZABLE_OWNER");
      slot = pc3Materialize(tx, slot, label, ancestors);
      pathSlots.push(slot.id);
      continue;
    }
    let relation = requireRelation(tx.state, slot);
    let owner = endpointCopy(relation.target);
    let label = labelForOwner(tx.state, owner, segment);
    let matches = matchingMemberRelations(tx.state, owner, label);
    if (matches.length > 1) reject("AMBIGUOUS_CONTEXT_PATH");
    if (matches.length === 1) {
      const [id, member] = matches[0];
      if (!member.bound) reject("UNBOUND_SLOT");
      slot = P(id);
      pathSlots.push(id);
      continue;
    }

    if (owner.sort === "P") reject("NON_MATERIALIZABLE_OWNER");
    const node = tx.state.mo.nodes.get(owner.id);
    if (!node) reject("MISSING_OWNER");

    if (node.kind === "null") {
      const objectEndpoint = appendJSON(tx, {}, "lvalue-promote");
      guardedRebind(tx, slot, objectEndpoint, "lvalue-promote-rebind");
      relation = requireRelation(tx.state, slot);
      owner = endpointCopy(relation.target);
      label = Key(segment);
      matches = matchingMemberRelations(tx.state, owner, label);
    } else if (node.kind === "array") {
      reject("ARRAY_AUTOEXTEND_UNSUPPORTED");
    } else if (node.kind !== "object") {
      reject("NON_MATERIALIZABLE_OWNER");
    }

    if (matches.length > 1) reject("AMBIGUOUS_CONTEXT_PATH");
    if (matches.length === 1) {
      const [id, member] = matches[0];
      if (!member.bound) reject("UNBOUND_SLOT");
      slot = P(id);
    } else {
      slot = createNullMember(tx, owner, label);
    }
    pathSlots.push(slot.id);
  }
  observeReads(tx, pathSlots);
  const result = { address, slot, pathSlots, parsed };
  record(tx, { op: "plan-lvalue", frame: frameId, address, slot: slot.id, pathSlots });
  return result;
}

function planLValues(tx, frameId, addresses, { conflictCheck = true } = {}) {
  const plans = addresses.map(address => planOneLValue(tx, frameId, address));
  if (!conflictCheck) return plans;
  for (let i = 0; i < plans.length; i += 1) {
    for (let j = i + 1; j < plans.length; j += 1) {
      if (plans[i].slot.id === plans[j].slot.id) reject("H_ALIAS_CONFLICT");
      if (plans[j].pathSlots.slice(0, -1).includes(plans[i].slot.id) ||
          plans[i].pathSlots.slice(0, -1).includes(plans[j].slot.id)) {
        reject("H_PREFIX_CONFLICT");
      }
    }
  }
  return plans;
}

export function stagePlanLValuesPC2A1(session, frameId, addresses, options = {}) {
  const tx = beginTransaction(session);
  const plans = planLValues(tx, frameId, addresses, options);
  return { session: committedSession(tx), plans, attemptedTrace: tx.attemptedTrace };
}

function exactReference(tx, slot) {
  const relation = readRelation(tx, slot);
  if (relation.target.sort !== "N") return null;
  const node = tx.state.mo.nodes.get(relation.target.id);
  if (!node || node.kind !== "object") return null;
  observeShape(tx,relation.target);
  const structural = structuralRelations(tx.state, relation.target);
  const refEntries = structural.filter(([, member]) => member.label.kind === "key" && member.label.value === "$ref");
  if (refEntries.length === 0) return null;
  if (structural.length !== 1 || refEntries.length !== 1) reject("MALFORMED_REFERENCE");
  const [refId, refRelation] = refEntries[0];
  if (isS2Family(tx.profile)) guardCapabilityRead(tx, P(refId), refRelation);
  observeReads(tx, [refId]);
  if (!refRelation.bound || refRelation.target.sort !== "N") reject("MALFORMED_REFERENCE");
  const value = projectValue(tx, refRelation.target);
  if (typeof value !== "string") reject("MALFORMED_REFERENCE");
  return value;
}

function prepareRoleTerm(tx, callerFrame, sourceSlot, { lvalue }) {
  const address = exactReference(tx, sourceSlot);
  if (address === null) return { slot: sourceSlot, reads: [] };
  if (lvalue) {
    const plan = planLValues(tx, callerFrame, [address], { conflictCheck: false })[0];
    return { slot: plan.slot, reads: plan.pathSlots };
  }
  const resolved = resolveWithLoad(tx, callerFrame, address);
  return { slot: resolved.slot, reads: resolved.readSlots };
}

function prepareController(tx, callerFrame, controllerSlot) {
  const address = exactReference(tx, controllerSlot);
  if (address === null) return { kind: "slot", slot: controllerSlot, reads: [] };
  const resolved = resolveWithLoad(tx, callerFrame, address);
  return { kind: "ref", slot: resolved.slot, reads: resolved.readSlots };
}

function writeScalarToR(tx, frameId, value, tags) {
  if (value === null) return;
  const endpoint = appendJSON(tx, value, "scalar-copy", tags);
  const slot = roleSlot(tx.state, frameId, "R");
  guardedRebind(tx, slot, endpoint, "scalar-write");
  record(tx, { op: "scalar", frame: frameId, R: slot.id, value });
}

function writePredicateToS(tx, frameId, value) {
  const endpoint = appendJSON(tx, value, "predicate-copy");
  const slot = roleSlot(tx.state, frameId, "S");
  guardedRebind(tx, slot, endpoint, "predicate-write");
  record(tx, { op: "predicate", frame: frameId, S: slot.id, value });
}

function normalizePublicPSlot(value) {
  if (typeof value === "string") return P(value);
  if (!value || typeof value !== "object" || value.sort !== "P" || typeof value.id !== "string") {
    reject("INVALID_SLOT");
  }
  return P(value.id);
}

function copySlots(tx, O, S, frameId = null) {
  const source = readRelation(tx, O);
  readRelation(tx, S);
  if (O.id === S.id) {
    record(tx, { op: "copy", frame: frameId, O: O.id, S: S.id, status: "NOOP_SAME_P" });
    return;
  }
  let value;
  try {
    value = projectValue(tx, source.target);
  } catch (error) {
    if (error?.diagnostic) reject("COPY_NONPROJECTABLE");
    throw error;
  }
  const endpoint = appendJSON(tx, value, "copy-embed", tx.numericTags ? captureNumericTags(tx,source.target) : undefined);
  guardedRebind(tx, S, endpoint, "copy-rebind");
  record(tx, { op: "copy", frame: frameId, O: O.id, S: S.id, status: "OK" });
}

export function copyPC2A1Slots(session, O, S) {
  const tx = beginTransaction(session);
  try {
    const oSlot = normalizePublicPSlot(O);
    const sSlot = normalizePublicPSlot(S);
    copySlots(tx, oSlot, sSlot);
    return {
      session: committedSession(tx),
      diagnostic: null,
      attemptedTrace: tx.attemptedTrace,
      committedTrace: tx.attemptedTrace.map(entry => cloneJSON(entry))
    };
  } catch (error) {
    if (!error?.diagnostic) throw error;
    return { session, diagnostic: error.diagnostic, attemptedTrace: tx.attemptedTrace, committedTrace: [] };
  }
}

function primitiveCopy(tx, frameId) {
  copySlots(tx, roleSlot(tx.state, frameId, "O"), roleSlot(tx.state, frameId, "S"), frameId);
}

function primitiveAddEntity(tx, frameId) {
  const O = roleSlot(tx.state, frameId, "O");
  const S = roleSlot(tx.state, frameId, "S");
  const source = readRelation(tx, O);
  let value;
  try {
    value = projectValue(tx, source.target);
  } catch (error) {
    if (error?.diagnostic) reject("ADD_ENTITY_NONPROJECTABLE");
    throw error;
  }

  let name;
  do {
    name = `pc2-ent-${tx.host.nextEntity++}`;
  } while (tx.registry.has(name) || tx.namespace.has(name));

  tx.registry.set(name, cloneJSON(value));
  if (tx.numericTags) tx.registryTags.set(name,[...captureNumericTags(tx,source.target)]);
  record(tx, { op: "host.add", name, frame: frameId, status: "STAGED" });
  const endpoint = appendJSON(tx, name, "add-entity-id");
  guardedRebind(tx, S, endpoint, "add-entity-result");
  record(tx, { op: "add_entity", frame: frameId, O: O.id, S: S.id, name, status: "OK" });
}

function primitivePredicateKind(tx, frameId, expectedKind) {
  const O = roleSlot(tx.state, frameId, "O");
  const relation = readRelation(tx, O);
  const value = relation.target.sort === "N" ? tx.state.mo.nodes.get(relation.target.id) : null;
  return writePredicateToS(tx, frameId, value?.kind === expectedKind);
}

function aliasSlots(tx, O, S, frameId = null) {
  const source = readRelation(tx, O);
  const target = readRelation(tx, S);
  if (O.id === S.id || sameEndpoint(source.target, target.target)) {
    record(tx, { op: "alias", frame: frameId, O: O.id, S: S.id, status: "NOOP" });
    return;
  }
  if (tx.capability) reject("ITERATOR_UNPROVEN_EFFECT");
  guardedRebind(tx, S, endpointCopy(source.target), "alias-rebind");
  record(tx, { op: "alias", frame: frameId, O: O.id, S: S.id, status: "OK" });
}

function primitiveAlias(tx, frameId) {
  aliasSlots(tx, roleSlot(tx.state, frameId, "O"), roleSlot(tx.state, frameId, "S"), frameId);
}

function primitiveView(tx, frameId) {
  const current = frameRecord(tx.state, frameId);
  if (current.parent === null) reject("VIEW_PARENT_REQUIRED");
  const parent = frameRecord(tx.state, current.parent);
  const view = createFrameTx(tx, {
    E: parent.roles.E,
    O: parent.roles.O,
    R: current.roles.S,
    S: parent.roles.S
  }, current.parent, "VIEW");
  record(tx, {
    op: "view-enter",
    from: frameId,
    to: view,
    parent: current.parent,
    model: current.roles.O,
    R: current.roles.S
  });
  return executeRetiringFrame(tx,view,()=>executeSlot(tx,view,P(current.roles.O)));
}

function collectStructuralClosure(tx, rootSlot) {
  const root = readRelation(tx, rootSlot);
  const Pset = new Set([rootSlot.id]);
  const Nset = new Set();
  const stack = [endpointCopy(root.target)];
  while (stack.length) {
    const endpoint = stack.pop();
    if (endpoint.sort !== "N") reject("ITERATOR_NONPROJECTABLE");
    if (Nset.has(endpoint.id)) continue;
    const node = tx.state.mo.nodes.get(endpoint.id);
    if (!node) reject("ITERATOR_NONPROJECTABLE");
    Nset.add(endpoint.id);
    observeShape(tx,endpoint);
    for (const [id, relation] of structuralRelations(tx.state, endpoint)) {
      if (!relation.bound || relation.target.sort !== "N") reject("ITERATOR_NONPROJECTABLE");
      if (isS2Family(tx.profile)) guardCapabilityRead(tx, P(id), relation);
      Pset.add(id);
      observeReads(tx, [id]);
      stack.push(endpointCopy(relation.target));
    }
  }
  return { P: Pset, N: Nset };
}

function setIntersects(a, b) {
  for (const value of a) if (b.has(value)) return true;
  return false;
}

function compoundIntersection(tx, a, b) {
  for (const id of a) {
    if (!b.has(id)) continue;
    const kind = tx.state.mo.nodes.get(id)?.kind;
    if (kind === "array" || kind === "object") return true;
  }
  return false;
}

// Explicit host authorization by address is only an admission selector.
// It neither materializes nor loads a namespace, and never grants capability
// by name during an item. On admission pin the same exact P/N/E triple as S4.
function deferredGrowthPaths(grant) {
  try {
    const iterator=parseAddress(grant.iteratorAddress),target=parseAddress(grant.targetAddress);
    if(iterator.kind!=="global"||target.kind!=="global"||!iterator.segments.length||
       !target.segments.length||iterator.name!==target.name) reject("GET_GROWTH_GRANT_INVALID");
    return {iterator,target};
  } catch(error) {
    if(error?.diagnostic)reject("GET_GROWTH_GRANT_INVALID");
    throw error;
  }
}
function prepareIteratorGrowthGrant(tx, kind, E, protectedP, protectedN, outputClosure) {
  let grant = tx.growthGrant;
  if (tx.profile !== EXEC_PROFILE_PC3_S4 || !grant) return null;
  if(Object.hasOwn(grant,"iteratorAddress")){
    const paths=deferredGrowthPaths(grant);
    if(!tx.namespace.has(paths.iterator.name))return null;
    // Selector matching is admission metadata, not a program read. Resolve
    // existing P only; no capability relaxation is applied to program reads.
    const selector=resolveParsedExisting({...tx,capability:null,shapeDependencies:null},null,paths.iterator);
    if(selector.slot.id!==E.id)return null;
    if(kind!=="foreachobj"||tx.capability||tx.multiHDepth)reject("GET_GROWTH_GRANT_SCOPE");
    const slot=resolveParsedExisting(tx,null,paths.target).slot;
    const binding=readRelation(tx,slot);
    if(binding.target.sort!=="N")reject("GET_GROWTH_GRANT_INVALID");
    grant={iterator:E.id,slot:slot.id,owner:binding.target.id};
  }
  if(grant.iterator!==E.id)return null;
  if (kind !== "foreachobj" || tx.capability || tx.multiHDepth) reject("GET_GROWTH_GRANT_SCOPE");
  const slot = P(grant.slot);
  const relation = readRelation(tx, slot);
  if (relation.target.sort !== "N" || relation.target.id !== grant.owner ||
      tx.state.mo.nodes.get(grant.owner)?.kind !== "array") reject("GET_GROWTH_GRANT_INVALID");
  const closure = collectStructuralClosure(tx, slot);
  if (setIntersects(closure.P,protectedP) || compoundIntersection(tx,closure.N,protectedN) ||
      setIntersects(closure.P,outputClosure.P) || compoundIntersection(tx,closure.N,outputClosure.N))
    reject("GET_GROWTH_GRANT_OVERLAP");
  const value = projectValue(tx,relation.target);
  if (!Array.isArray(value) || value.length > MATERIALIZATION_LIMIT) reject("GET_GROWTH_GRANT_INVALID");
  pc3UniqueStructuralAncestry(tx,slot,relation.target);
  // Pin once in the actual transaction; later invocations cannot retarget it.
  tx.growthGrant=grant;
  record(tx,{op:"get-growth-grant",...grant,status:"OK"});
  return grant;
}

function iteratorPreflight(tx, frameId, kind) {
  const outer = tx.capability;
  if (outer && !isS2Family(tx.profile)) reject("ITERATOR_UNPROVEN_EFFECT");
  const frame = frameRecord(tx.state, frameId);
  if (frame.parent === null) reject("ITERATOR_PARENT_REQUIRED");
  const E = P(frame.roles.E);
  const O = P(frame.roles.O);
  const R = P(frame.roles.R);
  const S = P(frame.roles.S);
  for (const slot of [E, O, R, S]) requireRelation(tx.state, slot);
  if (outer && !outer.ownedP.has(R.id)) reject("ITERATOR_FOREIGN_WRITE");
  if (R.id === PC2_A1_ROOT_SOURCE_SLOT || R.id === O.id || R.id === S.id || R.id === E.id) {
    reject("ITERATOR_OUTPUT_OVERLAP");
  }

  const inputClosure = collectStructuralClosure(tx, O);
  const modelClosureE = collectStructuralClosure(tx, E);
  const modelClosureS = collectStructuralClosure(tx, S);
  const outputClosure = collectStructuralClosure(tx, R);
  const protectedP = new Set([...inputClosure.P, ...modelClosureE.P, ...modelClosureS.P]);
  const protectedN = new Set([...inputClosure.N, ...modelClosureE.N, ...modelClosureS.N]);
  if (protectedP.has(R.id) || setIntersects(outputClosure.P, protectedP) ||
      compoundIntersection(tx, outputClosure.N, protectedN)) {
    reject("ITERATOR_OUTPUT_OVERLAP");
  }

  const inputRelation = readRelation(tx, O);
  let items;
  if (inputRelation.target.sort !== "N") reject("ITERATOR_INPUT_REQUIRED");
  // Bounded A2 iterators admit only the full finite plain-JSON image. This is
  // intentionally stricter than legal R0 MO state (which may contain cycles,
  // sharing and structurally decorated scalar nodes).
  projectValue(tx, inputRelation.target);
  const inputNode = tx.state.mo.nodes.get(inputRelation.target.id);
  if (kind === "where" && inputNode?.kind === "null") items = [];
  else {
    if (inputNode?.kind !== "array") {
      if (kind === "foreachobj" && inputNode?.kind === "null") reject("ITERATOR_INPUT_REQUIRED");
      reject("ARRAY_REQUIRED");
    }
    items = arrayMembers(tx.state, inputRelation.target);
  }

  const outputRelation = readRelation(tx, R);
  if (outputRelation.target.sort !== "N") reject("ITERATOR_OUTPUT_INVALID");
  // The previous output value is part of iterator admission even though it is
  // replaced on success. Reject a cyclic/non-JSON old value before iterator-enter.
  projectValue(tx, outputRelation.target);
  const outputNode = tx.state.mo.nodes.get(outputRelation.target.id);
  if (kind === "where") {
    if (outputNode?.kind !== "null" && outputNode?.kind !== "array") reject("ITERATOR_OUTPUT_INVALID");
    if (outputNode?.kind === "array") arrayMembers(tx.state, outputRelation.target);
  } else {
    if (outputNode?.kind !== "null" && outputNode?.kind !== "array" &&
        !(outer && isS2Family(tx.profile) && outputNode?.kind === "boolean"))
      reject("ITERATOR_OUTPUT_INVALID");
    if (outputNode?.kind === "array" && arrayMembers(tx.state, outputRelation.target).length !== 0) {
      reject("ITERATOR_OUTPUT_NOT_EMPTY");
    }
  }

  const growthGrant = prepareIteratorGrowthGrant(tx,kind,E,protectedP,protectedN,outputClosure);
  record(tx, {
    op: "iterator-enter",
    kind,
    frame: frameId,
    E: E.id,
    O: O.id,
    R: R.id,
    S: S.id,
    count: items.length
  });
  const freshArray = appendJSON(tx, [], `${kind}-output-array`);
  guardedRebind(tx, R, freshArray, `${kind}-output-reset`);
  return { frame, E, O, R, S, items, outputArray: freshArray, growthGrant };
}

function createIteratorIndex(tx, outputSlot, index, kind) {
  const output = readRelation(tx, outputSlot);
  if (output.target.sort !== "N" || tx.state.mo.nodes.get(output.target.id)?.kind !== "array") {
    reject("ITERATOR_OUTPUT_INVALID");
  }
  const initial = appendJSON(tx, null, `${kind}-item-null`);
  const id = freshRelation(tx);
  applyOneMO(tx, {
    op: "createRelation",
    id,
    owner: endpointCopy(output.target),
    label: Index(index),
    target: initial
  }, `${kind}-item-index`);
  return P(id);
}

function withIteratorCapability(tx, capability, fn) {
  const previous = tx.capability;
  tx.capability = capability;
  try {
    return fn();
  } finally {
    tx.capability = previous;
  }
}

function itemCapability(tx, resultP, outputP, outputN, previousP, previousN, itemIndex) {
  const s2 = isS2Family(tx.profile);
  const outer = s2 ? tx.capability : null;
  const initial = s2 ? readRelation(tx, resultP).target : null;
  return {
    kind: "iterator-item",
    itemIndex,
    ownedP: new Set([resultP.id]),
    ownedN: new Set(initial?.sort === "N" ? [initial.id] : []),
    forbiddenReadP: new Set([...(outer?.forbiddenReadP ?? []), outputP.id, ...previousP]),
    forbiddenReadN: new Set([...(outer?.forbiddenReadN ?? []), outputN.id, ...previousN])
  };
}

// Only published structural identities escape an inner item capability.
function rememberIteratorOutput(tx, slot, previousP, previousN, child = null) {
  if (!isS2Family(tx.profile)) {
    const relation = readRelation(tx, slot);
    previousP.push(slot.id);
    if (relation.target.sort === "N") previousN.push(relation.target.id);
    return;
  }
  const closure = collectStructuralClosure(tx, slot);
  if (child) {
    if ([...closure.P].some(id => !child.ownedP.has(id)) ||
        [...closure.N].some(id => !child.ownedN.has(id))) reject("ITERATOR_UNPROVEN_EFFECT");
    if (tx.capability) {
      for (const id of closure.P) tx.capability.ownedP.add(id);
      for (const id of closure.N) tx.capability.ownedN.add(id);
    }
  }
  previousP.push(...closure.P);
  previousN.push(...closure.N);
}

function primitiveWhere(tx, frameId) {
  const prep = iteratorPreflight(tx, frameId, "where");
  const previousP = [];
  const previousN = [];
  let outputIndex = 0;
  for (let i = 0; i < prep.items.length; i += 1) {
    const itemP = prep.items[i];
    consumeExecutionFuel(tx, frameId, itemP);
    const boolEndpoint = appendJSON(tx, null, "where-bool-null");
    const boolP = createRuntimeSlot(tx, boolEndpoint, "where-bool-slot");
    const itemFrame = createFrameTx(tx, {
      E: prep.E.id,
      O: itemP.id,
      R: boolP.id,
      S: boolP.id
    }, prep.frame.parent, "where-item");
    record(tx, { op: "iterator-item", kind: "where", index: i, frame: itemFrame, O: itemP.id, R: boolP.id, S: boolP.id });
    const cap = itemCapability(tx, boolP, prep.R, prep.outputArray, previousP, previousN, i);
    if (isS2Family(tx.profile) && tx.capability)
      tx.capability.ownedN.delete(boolEndpoint.id);
    withIteratorCapability(tx, cap, () => executeSlot(tx, itemFrame, prep.S));

    const boolRelation = readRelation(tx, boolP);
    const boolNode = boolRelation.target.sort === "N" ? tx.state.mo.nodes.get(boolRelation.target.id) : null;
    if (boolNode?.kind !== "boolean" || boolNode.payload !== true) {
      retireFrameTx(tx, itemFrame);
      continue;
    }

    const outP = createIteratorIndex(tx, prep.R, outputIndex++, "where");
    copySlots(tx, itemP, outP, itemFrame);
    rememberIteratorOutput(tx, outP, previousP, previousN);
    retireFrameTx(tx, itemFrame);
  }
  const resultRelation = readRelation(tx, prep.R);
  record(tx, {
    op: "iterator-exit",
    kind: "where",
    frame: frameId,
    R: prep.R.id,
    result: projectValue(tx, resultRelation.target)
  });
}

function primitiveForeach(tx, frameId) {
  const prep = iteratorPreflight(tx, frameId, "foreachobj");
  const previousP = [];
  const previousN = [];
  for (let i = 0; i < prep.items.length; i += 1) {
    consumeExecutionFuel(tx, frameId, prep.items[i]);
    // Iterator allocator creates exactly one fresh result occurrence before body execution.
    const resultP = createIteratorIndex(tx, prep.R, i, "foreachobj");
    const itemFrame = createFrameTx(tx, {
      E: prep.E.id,
      O: prep.items[i].id,
      R: resultP.id,
      S: resultP.id
    }, prep.frame.parent, "foreach-item");
    record(tx, {
      op: "iterator-item",
      kind: "foreachobj",
      index: i,
      frame: itemFrame,
      O: prep.items[i].id,
      R: resultP.id,
      S: resultP.id
    });
    const cap = itemCapability(tx, resultP, prep.R, prep.outputArray, previousP, previousN, i);
    if (prep.growthGrant) cap.growthGrant = prep.growthGrant;
    withIteratorCapability(tx, cap, () => executeSlot(tx, itemFrame, prep.S));
    rememberIteratorOutput(tx, resultP, previousP, previousN, cap);
    retireFrameTx(tx, itemFrame);
  }
  const outputRelation = readRelation(tx, prep.R);
  record(tx, {
    op: "iterator-exit",
    kind: "foreachobj",
    frame: frameId,
    R: prep.R.id,
    result: projectValue(tx, outputRelation.target)
  });
}


function defaultNumericTag(value) {
  if (!Number.isFinite(value)) reject("NUMERIC_RANGE");
  if (Object.is(value,-0)) return "float:-0";
  if (Number.isInteger(value)) {
    if (!Number.isSafeInteger(value)) reject("NUMERIC_RANGE");
    return value<0 ? "signed":"unsigned";
  }
  return "float";
}
function checkNumericTag(value, tag) {
  if (!Number.isFinite(value)) reject("NUMERIC_RANGE");
  if (tag==="float" || (tag==="float:-0" && value===0)) return;
  if ((tag==="signed" || tag==="unsigned") && Number.isSafeInteger(value) &&
      (tag!=="unsigned" || value>=0)) return;
  reject("NUMERIC_METADATA_REQUIRED");
}
function rawNumericInput(text, maxNodes = text.length) {
  const marker=Symbol("numeric-token");
  const {value:parsed}=parseJSONSource(text,{maxNodes,reviver:(_key,value,context)=>{
    if (typeof value!=="number") return value;
    if (!context?.source) reject("NUMERIC_RAW_CONTEXT_REQUIRED");
    const token=context.source;
    const tag=/[.eE]/.test(token) ? (Object.is(value,-0)?"float:-0":"float")
      : token.startsWith("-") ? "signed":"unsigned";
    if (tag!=="float" && tag!=="float:-0" && !Number.isSafeInteger(value)) reject("NUMERIC_RANGE");
    checkNumericTag(value,tag);
    return {[marker]:true,value,tag};
  }});
  const tags=new Map();
  function unwrap(v,path=[]) {
    if(v && typeof v==="object" && v[marker]) {
      tags.set(JSON.stringify(path),v.tag);return v.value;
    }
    if(Array.isArray(v)) return v.map((c,i)=>unwrap(c,[...path,i]));
    if(v && typeof v==="object") return Object.fromEntries(Object.entries(v).map(([k,c])=>[k,unwrap(c,[...path,k])]));
    return v;
  }
  return {value:unwrap(parsed),tags};
}
function parsedNumericInput(value,providedTags) {
  const tags=new Map();
  function visit(v,path=[]) {
    if(typeof v==="number"){
      const key=JSON.stringify(path),tag=providedTags?providedTags.get(key):defaultNumericTag(v);
      if(providedTags)checkNumericTag(v,tag);
      tags.set(key,tag);
    }
    else if(Array.isArray(v))v.forEach((c,i)=>visit(c,[...path,i]));
    else if(v && typeof v==="object")for(const [k,c] of Object.entries(v))visit(c,[...path,k]);
  }
  visit(value);return {value,tags};
}
function walkNumeric(state,root,visit,path=[]) {
  const node=state.mo.nodes.get(root.id);
  if(root.sort!=="N" || !node) reject("NUMERIC_METADATA_REQUIRED");
  if(node.kind==="number")visit(root.id,node.payload,path);
  if(node.kind==="array" || node.kind==="object")
    for(const [,r] of structuralRelations(state,root))walkNumeric(state,r.target,visit,[...path,r.label.value]);
}
function captureNumericTags(tx, root) {
  const tags=new Map();
  walkNumeric(tx.state,root,(id,value,path)=>{
    const tag=tx.numericTags.get(id);checkNumericTag(value,tag);tags.set(JSON.stringify(path),tag);
  });
  return tags;
}
function numericTag(tx, endpoint) {
  const node=tx.state.mo.nodes.get(endpoint.id);
  if(node?.kind!=="number")return null;
  const tag=tx.numericTags.get(endpoint.id);checkNumericTag(node.payload,tag);return tag;
}
function numericValue(value,tag){return tag==="float:-0"?-0:value;}
function floatTag(value){return Object.is(value,-0)?"float:-0":"float";}
function checkedInteger(n,tag) {
  if(tag==="unsigned")n=BigInt.asUintN(64,n);
  if(n>BigInt(Number.MAX_SAFE_INTEGER)||n<BigInt(Number.MIN_SAFE_INTEGER))reject("NUMERIC_RANGE");
  return Number(n);
}
function finiteFloat(value) {
  if(!Number.isFinite(value))reject("NUMERIC_RANGE");return value;
}
function legacyFixed(value,tag) {
  value=numericValue(value,tag);
  const neg=value<0 || Object.is(value,-0);
  const bits=new DataView(new ArrayBuffer(8));bits.setFloat64(0,Math.abs(value),false);
  const b=bits.getBigUint64(0,false), e=Number((b>>52n)&2047n), frac=b&((1n<<52n)-1n);
  const significand=e===0?frac:frac+(1n<<52n);
  const power=(e===0?-1022:e-1023)-52;
  let scaled=significand*1000000n;
  if(power>=0) scaled <<= BigInt(power);
  else {
    const d=1n<<BigInt(-power), q=scaled/d, rem=scaled%d;
    scaled=q+(2n*rem>d || (2n*rem===d && q%2n===1n)?1n:0n);
  }
  const digits=scaled.toString().padStart(7,"0");
  return (neg?"-":"")+digits.slice(0,-6)+"."+digits.slice(-6);
}
function utf8Size(value) {
  let n=0;
  for(const ch of value){const c=ch.codePointAt(0);n+=c<128?1:c<2048?2:c<65536?3:4;}
  return n;
}
function legacySize(value) {
  return value===null?0:Array.isArray(value)?value.length:typeof value==="object"?Object.keys(value).length:1;
}
function primitiveS3(tx,frameId,name) {
  const O=roleSlot(tx.state,frameId,"O"),R=roleSlot(tx.state,frameId,"R"),S=roleSlot(tx.state,frameId,"S");
  const read=slot=>{const endpoint=readRelation(tx,slot).target;return {endpoint,value:projectValue(tx,endpoint)};};
  const write=(slot,value,tag,tagMap)=>guardedRebind(tx,slot,appendJSON(tx,value,"pc3-value",tagMap??(tag?new Map([["[]",tag]]):undefined)),"pc3-write");
  if(name==="json/null"||name==="json/object")return write(R,name==="json/null"?null:{});
  const o=read(O), a=o.value, at=numericTag(tx,o.endpoint);
  const isFloat=t=>t?.startsWith("float");
  if(name==="size")return write(S,legacySize(a),"unsigned");
  if(name==="is_number")return write(S,typeof a==="number");
  if(name==="is_not_null")return write(S,a!==null);
  if(name==="sqrt"){
    if(typeof a!=="number")return write(S,null);
    if(a<0)reject("NUMERIC_DOMAIN");
    const v=Math.sqrt(numericValue(a,at));return write(S,v,floatTag(v));
  }
  if(name==="float"){
    let v;
    if(typeof a==="string"){
      if(!/^[\t\n\r ]*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?[\t\n\r ]*$/.test(a))reject("NUMERIC_TEXT");
      v=Number(a);
      // Conservative decimal-text underflow boundary; typed binary64 operands
      // retain their full finite domain. A zero significand is exact zero.
      if (/[1-9]/.test(a.split(/[eE]/)[0]) && Math.abs(v)<=2**-1022)
        reject("NUMERIC_RANGE");
    }else if(typeof a==="number")v=numericValue(a,at);
    else if(typeof a==="boolean")v=Number(a);
    else v=legacySize(a);
    finiteFloat(v);return write(S,v,floatTag(v));
  }
  if(name==="sum"){
    if(!Array.isArray(a))reject("ARRAY_REQUIRED");
    let i=0n,d=0;
    for(const p of arrayMembers(tx.state,o.endpoint)){
      const x=read(p),t=numericTag(tx,x.endpoint);
      if(!t)continue;
      if(isFloat(t))d=finiteFloat(d+numericValue(x.value,t));
      else {i+=BigInt(x.value);checkedInteger(i,"signed");}
    }
    if(d===0)return write(S,checkedInteger(i,"signed"),"signed");
    const v=finiteFloat(d+Number(i));return write(S,v,floatTag(v));
  }
  if(name==="sequence/integer"){
    if(!a||typeof a!=="object"||Array.isArray(a))reject("SEQUENCE_DOMAIN");
    const {from,to,step=1}=a;
    if(![from,to,step].every(Number.isSafeInteger)||step<=0)reject("SEQUENCE_DOMAIN");
    const values=[],tags=new Map(),count=from>to?0n:(BigInt(to)-BigInt(from))/BigInt(step)+1n;
    if(count>BigInt(MATERIALIZATION_LIMIT))reject("MATERIALIZATION_LIMIT");
    for(let i=0n;i<count;i++){values.push(Number(BigInt(from)+i*BigInt(step)));tags.set(JSON.stringify([Number(i)]),"signed");}
    return write(S,values,null,tags);
  }
  const subject=read(S),b=subject.value,bt=numericTag(tx,subject.endpoint);
  if(name==="=="||name==="!="){const same=jsonEqual(a,b);return write(R,name==="=="?same:!same);}
  if(name==="&&"){if(typeof a!=="boolean"||typeof b!=="boolean")reject("BOOLEAN_REQUIRED");return write(R,a&&b);}
  if(name===">"){
    const kind=v=>v===null?"null":Array.isArray(v)?"array":typeof v;
    if(kind(a)!==kind(b)||(at&&bt&&(isFloat(at)?"float":at)!==(isFloat(bt)?"float":bt)))return;
    const answer=typeof a==="string"?utf8Size(b)>utf8Size(a):typeof a==="object"?a!==null&&legacySize(b)>legacySize(a):b>a;
    return write(R,answer);
  }
  if(name==="*"||name==="-"||name===":"){
    if(!at||!bt)return write(R,null);
    if(name===":"&&a===0)reject("NUMERIC_ZERO_DIVISOR");
    if(isFloat(at)||isFloat(bt)){
      const x=numericValue(b,bt),y=numericValue(a,at),v=finiteFloat(name==="*"?x*y:name==="-"?x-y:x/y);
      return write(R,v,floatTag(v));
    }
    const t=at==="unsigned"||bt==="unsigned"?"unsigned":"signed";
    const convert=x=>t==="unsigned"?BigInt.asUintN(64,BigInt(x)):BigInt(x);
    const x=convert(b),y=convert(a);
    return write(R,checkedInteger(name==="*"?x*y:name==="-"?x-y:x/y,t),t);
  }
  if(name==="string/join"){
    if(typeof a!=="string"||!Array.isArray(b))reject("JOIN_DOMAIN");
    return write(R,arrayMembers(tx.state,subject.endpoint).map(p=>{
      const x=read(p),t=numericTag(tx,x.endpoint);
      if(x.value===null)return "";
      if(typeof x.value==="object")reject("JOIN_DOMAIN");
      if(t&&isFloat(t))return legacyFixed(x.value,t);
      return String(x.value);
    }).join(a));
  }
  if(name==="erase"){
    if(typeof a!=="string"||!b||typeof b!=="object"||Array.isArray(b))reject("ERASE_DOMAIN");
    const matches=matchingMemberRelations(tx.state,subject.endpoint,Key(a));
    if(!matches.length)return;
    if(matches.length!==1)reject("AMBIGUOUS_CONTEXT_PATH");
    pc3UniqueStructuralAncestry(tx,S,subject.endpoint);
    if (tx.profile === EXEC_PROFILE_PC3_S4 &&
        hasActiveRole(tx.state,matches[0][0]))
      reject("ACTIVE_FRAME_REFERENCE");
    applyOneMO(tx,{op:"deleteRelation",id:matches[0][0]},"pc3-erase");return;
  }
  if(name==="union"){
    const incoming=Array.isArray(a)?arrayMembers(tx.state,o.endpoint).map(p=>read(p)):a===null?[]:[o];
    const parts=incoming.map(x=>({value:x.value,tags:captureNumericTags(tx,x.endpoint)}));
    const sc=collectStructuralClosure(tx,S),oc=collectStructuralClosure(tx,O),rc=collectStructuralClosure(tx,R);
    if((parts.length||!Array.isArray(b))&&(setIntersects(sc.P,oc.P)||compoundIntersection(tx,sc.N,oc.N)))reject("PC3_MATERIALIZATION_OVERLAP");
    if(R.id!==S.id&&(setIntersects(sc.P,rc.P)||compoundIntersection(tx,sc.N,rc.N)))reject("PC3_MATERIALIZATION_OVERLAP");
    let length=Array.isArray(b)?b.length:0;
    if(!Array.isArray(b)){
      pc3UniqueStructuralAncestry(tx,S,subject.endpoint);
      if(b!==null)parts.unshift({value:b,tags:captureNumericTags(tx,subject.endpoint)});
      guardedRebind(tx,S,appendJSON(tx,[],"pc3-union-array"),"pc3-union");
    }
    if(parts.length){
      if(length+parts.length>MATERIALIZATION_LIMIT)reject("MATERIALIZATION_LIMIT");
      pc3Materialize(tx,S,Index(length+parts.length-1));
      for(const x of parts){
        const p=pc3Materialize(tx,S,Index(length++));
        guardedRebind(tx,p,appendJSON(tx,x.value,"pc3-union-copy",x.tags),"pc3-union");
      }
    }
    return copySlots(tx,S,R,frameId);
  }
  reject("UNKNOWN_CONTROLLER");
}
export function createPC3S3Session(source,{registry={},rawSource=false,rawRegistry={},sourceMaxNodes,modelState}={}){
  if(modelState!==undefined&&(rawSource||source!==null))reject("INVALID_SOURCE_MODEL");
  const input=modelState===undefined?(rawSource?rawNumericInput(source,sourceMaxNodes):parsedNumericInput(source)):null;
  const entries=registry instanceof Map?[...registry]:Object.entries(registry);
  const typed=new Map(entries.map(([k,v])=>[k,parsedNumericInput(v)]));
  for(const [k,v] of Object.entries(rawRegistry))typed.set(k,rawNumericInput(v));
  if(modelState!==undefined)validateE1State(modelState);
  const state=modelState??subjectivateNaturalJSON(input.value).state;
  const session=sessionFromState(state,new Map([...typed].map(([k,v])=>[k,v.value])));
  session.numericTags=new Map();
  session.registryTags=new Map([...typed].map(([k,v])=>[k,[...v.tags]]));
  if(input)walkNumeric(session.state,session.sourceRoot,(id,value,path)=>{
    const tag=input.tags.get(JSON.stringify(path));checkNumericTag(value,tag);session.numericTags.set(id,tag);
  });
  else for(const [id,node] of state.mo.nodes)if(node.kind==="number")session.numericTags.set(id,defaultNumericTag(node.payload));
  return session;
}

// R0 edits keep the existing occurrence identities. Numeric M follows live N,
// not JSON paths; only new or changed parsed numeric payloads get default tags.
export function reconcilePC3NumericState(session,state){
  const numericTags=new Map();
  for(const [id,node] of state.mo.nodes)if(node.kind==="number"){
    const old=session.state.mo.nodes.get(id);
    const tag=old?.kind==="number"&&old.payload===node.payload?session.numericTags.get(id):defaultNumericTag(node.payload);
    checkNumericTag(node.payload,tag);numericTags.set(id,tag);
  }
  return {...session,state,numericTags};
}

// Shared publication boundary for C2 receipts and Studio edits/adoption.
// A manual edit preserves host namespace bindings; descendants remain editable.
export function validateSessionPublication(session,previous=null,receipt=null){
 const {state,sourceRoot,registry,namespace}=session;
 validateE1State(state);
 if(!(registry instanceof Map)||!(namespace instanceof Map))reject("INVALID_SESSION_METADATA");
 const mo=state.mo,anchor=mo.relations.get(NATURAL_JSON_ROOT_SLOT);
 if(!mo.roots[0]||!anchor?.bound||!sameEndpoint(anchor.target,mo.roots[0])||!sameEndpoint(sourceRoot,mo.roots[0]))reject("SOURCE_ROOT_INCOHERENT");
 for(const [name,id] of namespace){
  const slot=mo.relations.get(id);
  if(!registry.has(name)||!slot?.bound||!sameEndpoint(slot.owner,sourceRoot)||slot.label.kind!=="role"||slot.label.value!=="pc1:e1:duplet")reject("PC2_CACHE_SLOT_PROTECTED");
  if(previous){
   const old=previous.state.mo.relations.get(id);
   if(!old?.bound||!sameEndpoint(old.owner,slot.owner)||!sameEndpoint(old.target,slot.target)||old.label.kind!==slot.label.kind||old.label.value!==slot.label.value)reject("PC2_CACHE_SLOT_PROTECTED");
  }
 }
 if(!(session.numericTags instanceof Map)||!(session.registryTags instanceof Map))reject("NUMERIC_METADATA_REQUIRED");
 for(const [id,node] of mo.nodes)if(node.kind==="number")checkNumericTag(node.payload,session.numericTags.get(id));
 if(session.registryTags.size!==registry.size)reject("NUMERIC_METADATA_REQUIRED");
 for(const [name,value] of registry){
  const entries=session.registryTags.get(name);
  if(!Array.isArray(entries))reject("NUMERIC_METADATA_REQUIRED");
  const tags=new Map(entries);
  if(tags.size!==entries.length)reject("NUMERIC_METADATA_REQUIRED");
  const observed=parsedNumericInput(value,tags).tags;
  if(observed.size!==tags.size)reject("NUMERIC_METADATA_REQUIRED");
 }
 if(receipt){
  const frame=state.frames.get(receipt.hostFrame),slot=receipt.resultSlot;
  if(!frame||frame.parent!==null||slot?.sort!=="P"||frame.roles.R!==slot.id||
    !Array.isArray(receipt.committedTrace)&&!Array.isArray(receipt.trace))reject("INVALID_EXECUTION_RECEIPT");
  const relation=requireRelation(state,slot);
  if(!jsonEqual(projectPlainJSONIndexed(mo,relation.target),cloneJSON(receipt.result)))reject("INVALID_EXECUTION_RECEIPT");
 }
}

function primitiveConditional(tx, frameId, name) {
  const frame = frameRecord(tx.state, frameId);
  if (frame.parent === null) reject("CONDITION_PARENT_REQUIRED");
  const role = name === "if_rel_then_obj_else_sub" ? "R" : "O";
  const predicate = projectValue(tx, readRelation(tx, roleSlot(tx.state, frameId, role)).target);
  if (typeof predicate !== "boolean") reject("CONDITION_BOOLEAN_REQUIRED");
  const branch = name === "if_rel_then_obj_else_sub" ? (predicate ? "O" : "S")
    : predicate === (name === "then") ? "S" : null;
  record(tx, { op: "conditional", frame: frameId, parent: frame.parent, name, predicate, branch });
  if (branch) return executeSlot(tx, frame.parent, roleSlot(tx.state, frameId, branch));
}

// S6a: a host observation, not an ordinary deterministic primitive.
// No host read in H independence proofs or iterator capabilities.
function primitiveS6Clock(tx,frameId){
  if(tx.isProbe||tx.multiHDepth)reject("CLOCK_H_UNPROVEN_EFFECT");
  if(tx.capability)reject("ITERATOR_UNPROVEN_EFFECT");
  if(typeof tx.clockRead!=="function")reject("CLOCK_UNAVAILABLE");
  let value;
  try{value=tx.clockRead();}catch{reject("CLOCK_UNAVAILABLE");}
  if(!Number.isSafeInteger(value)||Object.is(value,-0))reject("CLOCK_INVALID_READING");
  record(tx,{op:"host.clock",name:S6_CLOCK,frame:frameId,value,status:"OBSERVED"});
  if(tx.lastClock!==undefined&&value<tx.lastClock)reject("CLOCK_DECREASING");
  tx.lastClock=value;
  writeScalarToR(tx,frameId,value,new Map([["[]","signed"]]));
}
// User-thrown values are not kernel diagnostics.
class S6bUserThrow extends Error {
  constructor(value,tags){super("user throw");this.value=value;this.tags=tags;}
}
function s6bPayload(tx,slot){
  const root=readRelation(tx,slot).target;
  const value=projectValue(tx,root);
  return {value,tags:captureNumericTags(tx,root)};
}
// Bounded raw text projection; this is not an XML parser or an escaping API.
function s6bTextBuilder(){
  let bytes=0;const chunks=[];
  return {push(s){bytes+=utf8Size(s);if(bytes>S6B_TEXT_LIMIT)reject("S6B_TEXT_LIMIT");chunks.push(s);},finish(){return chunks.join("");}};
}
function s6bDump(value,tags,emit,path=[]){
  if(typeof value==="number"){
    const tag=tags.get(JSON.stringify(path));checkNumericTag(value,tag);
    let text=tag==="float:-0"?"-0.0":String(value);
    if(tag==="float"&&!/[.eE]/.test(text))text+=".0";
    emit(text);return;
  }
  if(Array.isArray(value)){
    emit("[");value.forEach((v,i)=>{if(i)emit(",");s6bDump(v,tags,emit,[...path,i]);});emit("]");return;
  }
  if(value!==null&&typeof value==="object"){
    emit("{");Object.keys(value).sort().forEach((k,i)=>{if(i)emit(",");emit(JSON.stringify(k));emit(":");s6bDump(value[k],tags,emit,[...path,k]);});emit("}");return;
  }
  emit(JSON.stringify(value));
}
function primitiveS6bText(tx,frameId,name){
  if(tx.isProbe||tx.multiHDepth)reject("S6B_H_UNPROVEN_EFFECT");
  const frame=frameRecord(tx.state,frameId);
  if(frame.parent===null)reject("S6B_TAG_PARENT_REQUIRED");
  const caller=frameRecord(tx.state,frame.parent);
  const O=P(frame.roles.O),R=P(frame.roles.R),S=P(frame.roles.S);
  if(O.id===R.id||S.id===R.id)reject("S6B_TAG_OVERLAP");
  if(tx.capability&&!tx.capability.ownedP.has(R.id))reject("ITERATOR_FOREIGN_WRITE");
  const rc=collectStructuralClosure(tx,R);
  for(const p of [O,S]){
    const c=collectStructuralClosure(tx,p);
    if(setIntersects(rc.P,c.P)||compoundIntersection(tx,rc.N,c.N))reject("S6B_TAG_OVERLAP");
  }
  const desc=s6bPayload(tx,S),d=desc.value;
  const valid=s=>typeof s==="string"&&/^[A-Za-z_][A-Za-z0-9_.:-]*$/.test(s);
  if(!d||typeof d!=="object"||Array.isArray(d)||!Object.hasOwn(d,"<>")||!valid(d["<>"])||
     Object.keys(d).some(k=>k!=="<>"&&!valid(k)))reject("S6B_TAG_DESCRIPTOR");
  const prior=readRelation(tx,R).target;
  const prefix=projectValue(tx,prior);
  const out=s6bTextBuilder();
  out.push(typeof prefix==="string"&&prefix.length?prefix:name==="xml"?'<?xml version="1.0" encoding="UTF-8"?>':"");
  out.push("<"+d["<>"]);
  for(const k of Object.keys(d).sort())if(k!=="<>"){out.push(" "+k+"=");s6bDump(d[k],desc.tags,out.push,[k]);}
  out.push(">");
  const scratch=createRuntimeSlot(tx,appendJSON(tx,null,"s6b-text-initial"),"s6b-text-scratch");
  const child=createFrameTx(tx,{E:caller.roles.E,O:caller.roles.O,R:scratch.id,S:caller.roles.S},caller.parent,"text-body");
  try{
    executeRetiringFrame(tx,child,()=>executeSlot(tx,child,O));
    if(!sameEndpoint(readRelation(tx,R).target,prior))reject("S6B_TAG_OVERLAP");
    const result=s6bPayload(tx,scratch);
    if(typeof result.value==="string")out.push(result.value);else s6bDump(result.value,result.tags,out.push);
    out.push("</"+d["<>"]+">");
    guardedRebind(tx,R,appendJSON(tx,out.finish(),"s6b-text-value"),"s6b-text-copy");
    record(tx,{op:"text-projection",name,frame:frameId,R:R.id,scratch:scratch.id,status:"OK"});
  }finally{if(tx.capability)tx.capability.ownedP.delete(scratch.id);}
}
function primitiveS6b(tx,frameId,name){
  if(tx.isProbe||tx.multiHDepth)reject("S6B_H_UNPROVEN_EFFECT");
  if(tx.capability)reject("ITERATOR_UNPROVEN_EFFECT");
  const frame=frameRecord(tx.state,frameId);
  if(name==="throw"||name==="print"){
    const {value,tags}=s6bPayload(tx,roleSlot(tx.state,frameId,"O"));
    if(name==="print"){
      record(tx,{op:"host.print",frame:frameId,format:"json-value",value,tags:[...tags],status:"STAGED"});
      return;
    }
    record(tx,{op:"user.throw",frame:frameId,status:"RAISED"});
    throw new S6bUserThrow(value,tags);
  }
  if(frame.parent===null)reject("CATCH_PARENT_REQUIRED");
  const caller=frameRecord(tx.state,frame.parent);
  const execute=slot=>{
    const child=createFrameTx(tx,{E:caller.roles.E,O:caller.roles.O,R:frame.roles.R,S:caller.roles.S},frame.parent,"catch-body");
    return executeRetiringFrame(tx,child,()=>executeSlot(tx,child,slot));
  };
  try{execute(P(frame.roles.O));}
  catch(error){
    if(!(error instanceof S6bUserThrow))throw error;
    const value=appendJSON(tx,error.value,"catch-payload-copy",error.tags);
    guardedRebind(tx,P(frame.roles.R),value,"catch-payload");
    record(tx,{op:"user.catch",frame:frameId,R:frame.roles.R,status:"CAUGHT"});
    execute(P(frame.roles.S));
  }
}
function dispatchPrimitive(tx, frameId, name) {
  record(tx, { op: "primitive-dispatch", frame: frameId, name });
  if (tx.clockProfile && name === S6_CLOCK) return primitiveS6Clock(tx,frameId);
  if(tx.s6bProfile&&S6B_PRIMITIVES.has(name))return primitiveS6b(tx,frameId,name);
  if(tx.s6bProfile===S6B_TEXT_PROFILE&&S6B_TEXT_PRIMITIVES.has(name))return primitiveS6bText(tx,frameId,name);
  if (name === "=") return primitiveCopy(tx, frameId);
  if (name === "add_entity") {
    if (tx.capability) reject("ITERATOR_UNPROVEN_EFFECT");
    return primitiveAddEntity(tx, frameId);
  }
  if (!isA2Family(tx.profile)) reject("UNKNOWN_CONTROLLER");
  if (isPC3(tx.profile) && name === "get") return primitiveGetPC3(tx, frameId);
  if (isS3Family(tx.profile) && S3_PRIMITIVES.has(name)) return primitiveS3(tx,frameId,name);
  if (isS2Family(tx.profile) && S2_CONDITIONALS.has(name))
    return primitiveConditional(tx, frameId, name);
  if (name === "is_string") return primitivePredicateKind(tx, frameId, "string");
  if (name === "is_null") return primitivePredicateKind(tx, frameId, "null");
  if (name === "where") return primitiveWhere(tx, frameId);
  if (name === "foreachobj") return primitiveForeach(tx, frameId);
  if (name === "ALIAS") return primitiveAlias(tx, frameId);
  if (name === "VIEW") return primitiveView(tx, frameId);
  reject("UNKNOWN_CONTROLLER");
}

function executeVector(tx, frameId, endpoint) {
  observeShape(tx,endpoint);
  const items = arrayMembers(tx.state, endpoint);
  for (const item of items) executeSlot(tx, frameId, item);
}

function prepareBranchTerm(tx, frameId, sourceSlot) {
  const address = exactReference(tx, sourceSlot);
  if (address !== null) {
    const resolved = resolveWithLoad(tx, frameId, address);
    return { kind: "ref", slot: resolved.slot, reads: resolved.readSlots };
  }
  const relation = readRelation(tx, sourceSlot);
  if (relation.target.sort === "N" && tx.state.mo.nodes.get(relation.target.id)?.kind === "string") {
    const name = projectValue(tx, relation.target);
    if (tx.profile === EXEC_PROFILE_A1) return { kind: "primitive", name, reads: [] };
    // A2 EXEC keeps a bare string unresolved during C preparation. The common
    // executeSlot dispatch resolves primitive/address semantics in the sibling H.
    return { kind: "slot", slot: sourceSlot, reads: [] };
  }
  return { kind: "slot", slot: sourceSlot, reads: [] };
}

function executePreparedBranch(tx, frameId, prepared) {
  if (prepared.kind === "primitive") return dispatchPrimitive(tx, frameId, prepared.name);
  return executeSlot(tx, frameId, prepared.slot);
}

function consumeExecutionFuel(tx, frameId, slot) {
  const budget=tx.executionBudget;
  if(budget?.timed){
    if(budget.countOperations){budget.operations++;if(tx.isProbe)budget.probeFuel++;}
    return;
  }
  const remaining = tx.executionBudget ? tx.executionBudget.remaining : tx.executionFuel;
  if (!Number.isInteger(remaining) || remaining <= 0) {
    record(tx, {
      op: "execution-fuel",
      frame: frameId,
      slot: slot?.id ?? null,
      remaining: 0,
      status: "REJECT",
      diagnostic: "EXECUTION_FUEL_EXHAUSTED"
    });
    reject("EXECUTION_FUEL_EXHAUSTED");
  }
  if (tx.executionBudget) {
    tx.executionBudget.remaining -= 1;
    if (tx.profile === EXEC_PROFILE_PC3_S4 && tx.isProbe) tx.executionBudget.probeFuel += 1;
  } else tx.executionFuel -= 1;
}

function footprintFromTrace(trace, observedReads, preparedReads, baselineRelations) {
  const reads = new Set([...observedReads, ...preparedReads]);
  const writes = new Set();
  let unproven = false;

  for (const event of trace) {
    if (event.op === "resolve" && event.status === "OK") {
      for (const id of event.readSlots ?? []) reads.add(id);
    }
    if (event.op === "exec-slot" && event.slot) reads.add(event.slot);
    if (event.op === "copy" && event.O) reads.add(event.O);
    if (event.op === "add_entity" && event.O) reads.add(event.O);

    const actions = [];
    if (event.action) actions.push(event.action);
    if (Array.isArray(event.actions)) actions.push(...event.actions);
    for (const action of actions) {
      if (action?.op === "rebindRelation" || action?.op === "unbindRelation" || action?.op === "deleteRelation") {
        if (baselineRelations.has(action.id)) writes.add(action.id);
        else unproven = true;
      } else if (action?.op !== "createNode" && action?.op !== "createRelation") {
        // A1's remaining admitted MO actions only allocate fresh objects.
        // A new effect must be explicitly classified before multi-H admission.
        unproven = true;
      }
    }

    if (event.op === "pc3-erase" || event.op === "pc3-union" || event.op === "pc3-materialize" ||
        event.op === "lvalue-member" ||
        event.op === "lvalue-promote" ||
        event.op === "lvalue-promote-rebind" ||
        event.op === "host.add" ||
        event.op === "host.load" ||
        event.op === "iterator-enter" ||
        event.op === "view-enter" ||
        event.op === "alias") {
      unproven = true;
    }
  }

  return { reads, writes, unproven };
}

function intersects(a, b) {
  for (const value of a) if (b.has(value)) return true;
  return false;
}

// S4: disjoint, uniquely owned structural destination regions on the
// common post-preparation baseline. Fresh branch-local allocations are
// classified separately; the outer owner itself is not granted mutation.
function prepareBoundedHProof(tx, plans, mark) {
  const baselineRelations=tx.backend?{has:id=>tx.backend.readAt(mark,P(id))!==undefined}:new Set(tx.state.mo.relations.keys());
  const baselineNodes=tx.backend?{has:id=>tx.backend.readAt(mark,N(id))!==undefined}:new Set(tx.state.mo.nodes.keys());
  const regions = plans.map(plan => collectStructuralClosure(tx, plan.slot));
  for (let i = 0; i < regions.length; i++) {
    const region = regions[i];
    for (let j = i + 1; j < regions.length; j++) {
      if (setIntersects(region.P, regions[j].P) ||
          compoundIntersection(tx, region.N, regions[j].N))
        reject("H_UNPROVEN_INTERFERENCE");
    }
    // A compound in the mutable destination region must not be shared by an
    // external occurrence. Scalar N sharing is harmless for P rebinding.
    if(tx.backend){
      for(const id of region.N){
        const kind=tx.state.mo.nodes.get(id)?.kind;
        if(kind!=="array"&&kind!=="object")continue;
        if(incomingRelations(tx.state,N(id)).some(([p])=>!region.P.has(p)))reject("H_UNPROVEN_INTERFERENCE");
      }
    }else{
      for (const [id, relation] of tx.state.mo.relations) {
        if (!relation.bound || relation.target.sort !== "N" ||
            !region.N.has(relation.target.id) || region.P.has(id)) continue;
        const kind = tx.state.mo.nodes.get(relation.target.id)?.kind;
        if (kind === "array" || kind === "object") reject("H_UNPROVEN_INTERFERENCE");
      }
    }
    // Check actual structural ancestry even if a different lexical path
    // reaches the same container. An outer owner is not granted write access.
    const dest = requireRelation(tx.state, plans[i].slot);
    if (dest.owner.sort === "N" &&
        (dest.label.kind === "key" || dest.label.kind === "index"))
      pc3UniqueStructuralAncestry(tx, plans[i].slot, dest.owner, true);
  }
  return {baselineRelations,baselineNodes,regions,
    baselineBindings:tx.backend?{get:id=>tx.backend.readAt(mark,P(id))}:new Map(tx.state.mo.relations)};
}

function shapeIntersects(writes, reads) {
  const keys = [...reads].map(s=>JSON.parse(s));
  for (const w of writes) {
    const [owner,kind,value] = JSON.parse(w);
    if (keys.some(k=>k[0]===owner && (k.length===1 || (k[1]===kind && k[2]===value)))) return true;
  }
  return false;
}

// Only the branch's initial structural region or identities actually born
// in this branch may be mutated. Normalize fresh IDs by local birth order;
// another branch's fresh IDs must never be treated as ours on real replay.
function scopeHFootprint(tx, trace, observedReads, observedShapes, prepared, plan, proof, index) {
  const {baselineRelations,baselineNodes,baselineBindings,regions}=proof;
  const region=regions[index];
  const reads=new Set(),writes=new Set(),shapeReads=new Set(),shapeWrites=new Set();
  const freshP=new Map(),freshN=new Map(),freshBindings=new Map(),effects=[];
  let unproven=false;
  const pKey=id=>baselineRelations.has(id)?["P",id]:freshP.has(id)?["p",freshP.get(id)]:null;
  const nKey=id=>baselineNodes.has(id)?["N",id]:freshN.has(id)?["n",freshN.get(id)]:null;
  const epKey=ep=>ep?.sort==="N"?nKey(ep.id):ep?.sort==="P"?pKey(ep.id):null;
  // A baseline region is not a permanent capability. Rebinding its root
  // or an ancestor can detach an old subtree while a frame still names it.
  // Fresh branch-born identities remain local by origin; baseline ones
  // must still be structurally reachable at each mutation.
  const changed=new Map(), incoming=new Map();
  for(const id of region.P){
    const binding=baselineBindings.get(id);
    if(binding?.bound && binding.target?.sort==="N"){
      if(!incoming.has(binding.target.id)) incoming.set(binding.target.id,[]);
      incoming.get(binding.target.id).push(id);
    }
  }
  const liveBinding=id=>changed.has(id)?changed.get(id):baselineBindings.get(id);
  const reachableP=(id,seen)=>{
    if(!region.P.has(id))return false;
    const binding=liveBinding(id);
    if(!binding)return false;
    if(id===plan.slot.id)return true;
    return binding.owner?.sort==="N"&&reachableN(binding.owner.id,seen);
  };
  const reachableN=(id,seen=new Set())=>{
    if(!region.N.has(id)||seen.has(id))return false;
    const next=new Set(seen);next.add(id);
    return (incoming.get(id)??[]).some(p=>{
      const binding=liveBinding(p);
      return binding?.bound&&binding.target?.sort==="N"&&binding.target.id===id&&reachableP(p,next);
    });
  };
  const localP=id=>freshP.has(id)||reachableP(id,new Set());
  const localN=id=>freshN.has(id)||reachableN(id);
  const birth=(map,base,id)=>{
    if(base.has(id)||map.has(id)){unproven=true;return;}
    map.set(id,map.size);
  };
  const membership=(binding)=>{
    if(!binding||binding.owner?.sort!=="N"||!["key","index"].includes(binding.label?.kind)){
      unproven=true;return;
    }
    const owner=binding.owner.id;
    if(!localN(owner)){unproven=true;return;}
    if(baselineNodes.has(owner)) shapeWrites.add(JSON.stringify([owner,binding.label.kind,binding.label.value]));
  };
  const allReads=new Set([...observedReads,...(prepared.reads??[]),...plan.pathSlots]);
  const allShapes=new Set([...observedShapes,...(prepared.shapes??[])]);
  for(const event of trace){
    if(["host.add","host.load","alias","view-enter","pc3-get-granted-growth","get-growth-grant","get-growth-use"].includes(event.op))
      unproven=true;
    if(event.op==="resolve"&&event.status==="OK") for(const id of event.readSlots??[])allReads.add(id);
    if(event.op==="exec-slot"&&event.slot)allReads.add(event.slot);
    if(event.op==="copy"&&event.O)allReads.add(event.O);
    if(event.op==="where-bool-slot"){
      // Nonstructural kernel scratch, not permission to write its owner.
      birth(freshP,baselineRelations,event.id);
      if(event.status!=="OK"||event.initial?.sort!=="N"||!freshN.has(event.initial.id))unproven=true;
      effects.push(["scratch",pKey(event.id),epKey(event.initial)]);
    }
    for(const action of [...(event.action?[event.action]:[]),...(event.actions??[])]){
      if(action.op==="createNode"){
        birth(freshN,baselineNodes,action.id);
        effects.push(["N",nKey(action.id),action.kind,action.payload??null]);
      }else if(action.op==="createRelation"){
        birth(freshP,baselineRelations,action.id);
        if(action.target?.sort!=="N"||!freshN.has(action.target.id))unproven=true;
        membership(action);
        freshBindings.set(action.id,action);
        effects.push(["P",pKey(action.id),epKey(action.owner),action.label,epKey(action.target)]);
      }else if(action.op==="rebindRelation"||action.op==="deleteRelation"){
        if(!localP(action.id)||!pKey(action.id))unproven=true;
        if(baselineRelations.has(action.id))writes.add(action.id);
        if(action.op==="deleteRelation")membership(liveBinding(action.id)??freshBindings.get(action.id));
        else if(action.target?.sort!=="N"||!freshN.has(action.target.id))unproven=true;
        if(baselineRelations.has(action.id)){
          if(action.op==="deleteRelation")changed.set(action.id,null);
          else changed.set(action.id,{...liveBinding(action.id),bound:true,target:action.target});
        }
        effects.push([action.op,pKey(action.id),action.target?epKey(action.target):null]);
      }else unproven=true;
    }
  }
  for(const id of allReads){
    if(baselineRelations.has(id))reads.add(id);
    else if(!freshP.has(id))unproven=true;
  }
  for(const key of allShapes){
    const [owner]=JSON.parse(key);
    if(baselineNodes.has(owner))shapeReads.add(key);
    else if(!freshN.has(owner))unproven=true;
  }
  // Numeric type metadata is part of the actual branch effect, not merely
  // the JSON projection. Compare it by the same local allocation origin.
  effects.push(["numeric",...Array.from(freshN,([id,k])=>[k,tx.numericTags?.get(id)??null])]);
  return {reads,writes,shapeReads,shapeWrites,unproven,effects:JSON.stringify(effects)};
}

function sameIdSet(a, b) {
  return a.size === b.size && [...a].every(id => b.has(id));
}

function preflightHBranch(tx, source, plan, prepared, proof, index) {
  const mark=tx.backend?tx.backend.savepoint({canonicalOrder:true}):null;
  try{
    const probe = beginProbeTransaction(tx);
    const baselineRelations = proof?null:new Set(probe.state.mo.relations.keys());
    const h = createFrameTx(probe, {
      E: source.roles.E,
      O: source.roles.O,
      R: plan.slot.id,
      S: source.roles.S
    }, source.parent, "H-preflight");

    try {
      executePreparedBranch(probe, h, prepared);
      retireFrameTx(probe, h);
    } catch (error) {
      if (error?.diagnostic) {
        record(tx, { op: "H-preflight", R: plan.slot.id, status: "REJECT", diagnostic: error.diagnostic });
      }
      throw error;
    }

    if(proof) return scopeHFootprint(probe,probe.attemptedTrace,probe.readDependencies,
      probe.shapeDependencies,prepared,plan,proof,index);
    return footprintFromTrace(probe.attemptedTrace, probe.readDependencies,
      [...(prepared.reads ?? []), ...plan.pathSlots], baselineRelations);
  }finally{
    if(mark)tx.backend.rollback(mark);
  }
}

function validateHBranchIndependence(tx, source, plans, prepared, mark=null) {
  if (plans.length <= 1) return;

  const proof = tx.profile === EXEC_PROFILE_PC3_S4 ? prepareBoundedHProof(tx, plans, mark) : null;
  const footprints = plans.map((plan, index) => preflightHBranch(tx, source, plan, prepared[index], proof, index));
  if (footprints.some(footprint => footprint.unproven)) {
    reject("H_UNPROVEN_INTERFERENCE");
  }

  for (let i = 0; i < footprints.length; i += 1) {
    for (let j = i + 1; j < footprints.length; j += 1) {
      if (intersects(footprints[i].writes, footprints[j].writes) ||
          (proof && intersects(footprints[i].shapeWrites,footprints[j].shapeWrites))) {
        reject("H_WRITE_WRITE_CONFLICT");
      }
      if (intersects(footprints[i].writes, footprints[j].reads) ||
          intersects(footprints[j].writes, footprints[i].reads) ||
          (proof && (shapeIntersects(footprints[i].shapeWrites,footprints[j].shapeReads) ||
                     shapeIntersects(footprints[j].shapeWrites,footprints[i].shapeReads)))) {
        reject("H_READ_WRITE_CONFLICT");
      }
    }
  }
  if (proof) {
    record(tx, { op: "H-proof", status: "OK", branches: footprints.map(f => ({ reads: [...f.reads].sort(), writes: [...f.writes].sort(), shapeReads:[...f.shapeReads].sort(), shapeWrites:[...f.shapeWrites].sort() })) });
    return { ...proof, footprints };
  }
}

function executeLambdaObject(tx, frameId, modelSlot) {
  const { members } = objectMembers(tx, modelSlot);
  const branches = [...members.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  if (branches.length === 0) return;

  const preparationTraceStart = tx.attemptedTrace.length;
  const plans = planLValues(tx, frameId, branches.map(([key]) => key));
  const prepared = branches.map(([, slot]) => captureDependencies(tx,()=>{
    const start = tx.readDependencies.length;
    const shapeStart = tx.shapeDependencies?.length ?? 0;
    const term = prepareBranchTerm(tx, frameId, slot);
    return { ...term, reads: [...new Set([...term.reads, ...tx.readDependencies.slice(start)])],
      ...(tx.shapeDependencies ? {shapes:tx.shapeDependencies.slice(shapeStart)} : {}) };
  }));

  // R2 requires explicit warmup outside a multi-H family. A1 C-preparation
  // semantics (including shared local lvalue materialization) remain accepted,
  // but A2 must not silently perform a cold global host load while preparing H.
  if (isA2Family(tx.profile) && branches.length > 1) {
    const preparationTrace = tx.attemptedTrace.slice(preparationTraceStart);
    if (preparationTrace.some(event => event.op === "host.load" ||
        (isPC3(tx.profile) && tx.profile !== EXEC_PROFILE_PC3_S4 && event.op === "pc3-materialize"))) {
      record(tx, {
        op: "H-preparation",
        frame: frameId,
        status: "REJECT",
        diagnostic: "H_UNPROVEN_INTERFERENCE"
      });
      reject("H_UNPROVEN_INTERFERENCE");
    }
  }

  const destinations = new Set(plans.map(plan => plan.slot.id));
  for (const branch of prepared) {
    if (branch.reads.some(id => destinations.has(id))) reject("H_READ_WRITE_CONFLICT");
  }

  const source = frameRecord(tx.state, frameId);
  const mark=tx.backend&&plans.length>1?tx.backend.savepoint({retainBaseline:true}):null;
  try{
  const proof = validateHBranchIndependence(tx, source, plans, prepared,mark);

  for (let i = 0; i < branches.length; i += 1) {
    captureDependencies(tx,()=>{
    const [key, sourceSlot] = branches[i];
    const plan = plans[i];
    const traceStart = tx.attemptedTrace.length;
    const readStart = tx.readDependencies.length;
    const shapeStart = tx.shapeDependencies?.length ?? 0;
    const h = createFrameTx(tx, {
      E: source.roles.E,
      O: source.roles.O,
      R: plan.slot.id,
      S: source.roles.S
    }, source.parent, "H");
    record(tx, {
      op: "H-route",
      from: frameId,
      to: h,
      parent: source.parent,
      sourceBranch: sourceSlot.id,
      key,
      R: plan.slot.id,
      resolutionFrame: frameId,
      preparedKind: prepared[i].kind,
      preparedSlot: prepared[i].slot?.id ?? null
    });
    const previousDepth = tx.multiHDepth;
    if (proof) tx.multiHDepth = (previousDepth ?? 0) + 1;
    try {
      executeRetiringFrame(tx,h,()=>executePreparedBranch(tx,h,prepared[i]));
    } finally {
      if (proof) tx.multiHDepth = previousDepth;
    }
    if (proof) {
      const trace = tx.attemptedTrace.slice(traceStart);
      const actual = scopeHFootprint(tx,trace,tx.readDependencies.slice(readStart),
        tx.shapeDependencies.slice(shapeStart),prepared[i],plan,proof,i);
      const expected = proof.footprints[i];
      if (actual.unproven || !sameIdSet(actual.reads,expected.reads) ||
          !sameIdSet(actual.writes,expected.writes) ||
          !sameIdSet(actual.shapeReads,expected.shapeReads) ||
          !sameIdSet(actual.shapeWrites,expected.shapeWrites) ||
          actual.effects!==expected.effects) reject("H_EFFECT_DRIFT");
      record(tx, { op: "H-effect-check", R: plan.slot.id, status: "OK" });
    }
    },!!proof);
  }
  }finally{
    if(mark)tx.backend.release(mark);
  }
}

// Read the actual address occurrence, preserving existing dependency and
// capability accounting. Role selection itself never resolves an address.
function pc4Address(tx, reference, role) {
  const term = readRelation(tx, reference);
  if (term.target.sort !== "N" || tx.state.mo.nodes.get(term.target.id)?.kind !== "string")
    reject("PC4_" + PC4_ROLE_DIAG[role] + "REF_TYPE");
  return projectValue(tx, term.target);
}

function executeEntity(tx, callerFrame, modelSlot) {
  const { members } = objectMembers(tx, modelSlot);
  const c2 = tx.pc4Profile === PC4_ROLE_PROFILE;
  const controllerRef = c2 ? members.get(PC4_REF_KEY.R) : undefined;
  const controllerSlot = members.get(ROLE_KEY.R) ?? controllerRef;
  if (!controllerSlot) return executeLambdaObject(tx, callerFrame, modelSlot);

  const callerR = roleSlot(tx.state, callerFrame, "R");
  let O, controller, S;
  if (c2 || tx.pc4Profile === PC4_O_PROFILE) {
    // All conflicts precede any O/controller/S preparation, including loads
    // and materialization. O-only C1 retains its admitted behavior.
    for (const role of c2 ? ["O", "R", "S"] : ["O"]) {
      if (members.has(ROLE_KEY[role]) && members.has(PC4_REF_KEY[role]))
        reject("PC4_" + PC4_ROLE_DIAG[role] + "_ROLE_CONFLICT");
    }
    const local = members.get(ROLE_KEY.O), reference = members.get(PC4_REF_KEY.O);
    O = reference ? resolveWithLoad(tx, callerFrame, pc4Address(tx, reference, "O")).slot : local ?? callerR;
  } else O = members.has(ROLE_KEY.O)
    ? prepareRoleTerm(tx, callerFrame, members.get(ROLE_KEY.O), { lvalue: false }).slot
    : callerR;
  if (c2) {
    controller = controllerRef
      ? { kind: "ref", slot: resolveWithLoad(tx, callerFrame, pc4Address(tx, controllerRef, "R")).slot }
      : { kind: "slot", slot: controllerSlot };
    const subjectRef = members.get(PC4_REF_KEY.S);
    S = subjectRef
      ? planLValues(tx, callerFrame, [pc4Address(tx, subjectRef, "S")], { conflictCheck: false })[0].slot
      : members.get(ROLE_KEY.S) ?? callerR;
  } else {
    controller = prepareController(tx, callerFrame, controllerSlot);
    S = members.has(ROLE_KEY.S)
      ? prepareRoleTerm(tx, callerFrame, members.get(ROLE_KEY.S), { lvalue: true }).slot
      : callerR;
  }

  const child = createFrameTx(tx, {
    E: modelSlot.id,
    O: O.id,
    R: callerR.id,
    S: S.id
  }, callerFrame, "V");
  record(tx, {
    op: "V-enter",
    from: callerFrame,
    to: child,
    E: modelSlot.id,
    O: O.id,
    R: callerR.id,
    S: S.id,
    sourceController: controllerSlot.id,
    preparedController: controller.kind === "ref" ? controller.slot.id : controllerSlot.id
  });

  return executeRetiringFrame(tx,child,()=>executeSlot(tx,child,controller.kind === "ref" ? controller.slot : controllerSlot));
}

function executeSlot(tx, frameId, slot) {
  consumeExecutionFuel(tx, frameId, slot);
  const relation = readRelation(tx, slot);
  record(tx, { op: "exec-slot", frame: frameId, slot: slot.id });
  const endpoint = relation.target;
  if (endpoint.sort !== "N") reject("EXEC_ENDPOINT_NOT_JSON_NODE");
  const node = tx.state.mo.nodes.get(endpoint.id);
  if (!node) reject("EXEC_ENDPOINT_MISSING");

  if (node.kind === "null") return;
  if (node.kind === "boolean" || node.kind === "number") {
    return writeScalarToR(tx, frameId, projectValue(tx, endpoint),tx.numericTags ? captureNumericTags(tx,endpoint) : undefined);
  }
  if (node.kind === "string") {
    const name = projectValue(tx, endpoint);
    const admitted = isA2Family(tx.profile) ? A2_ADMITTED_PRIMITIVES : A1_ADMITTED_PRIMITIVES;
    if (admitted.has(name) || (isPC3(tx.profile) && name === "get") ||
        (isS2Family(tx.profile) && S2_CONDITIONALS.has(name)) ||
        (isS3Family(tx.profile) && S3_PRIMITIVES.has(name)) ||
        (tx.clockProfile && name === S6_CLOCK) || (tx.s6bProfile&&S6B_PRIMITIVES.has(name)) ||
        (tx.s6bProfile===S6B_TEXT_PROFILE&&S6B_TEXT_PRIMITIVES.has(name))) return dispatchPrimitive(tx, frameId, name);
    if (!isA2Family(tx.profile)) reject("UNKNOWN_CONTROLLER");
    const resolved = resolveWithLoad(tx, frameId, name);
    record(tx, { op: "exec-address", frame: frameId, address: name, slot: resolved.slot.id });
    return executeSlot(tx, frameId, resolved.slot);
  }
  if (node.kind === "array") return executeVector(tx, frameId, endpoint);

  const ref = exactReference(tx, slot);
  if (ref !== null) {
    const prepared = resolveWithLoad(tx, frameId, ref);
    record(tx, { op: "exec-ref", frame: frameId, address: ref, slot: prepared.slot.id });
    return executeSlot(tx, frameId, prepared.slot);
  }

  const { members } = objectMembers(tx, slot);
  const c2 = tx.pc4Profile === PC4_ROLE_PROFILE;
  if (members.has(ROLE_KEY.R) || (c2 && members.has(PC4_REF_KEY.R))) return executeEntity(tx, frameId, slot);
  // C2 reserves exact role keys in EXEC at every depth, not in DATA.
  if (isA2Family(tx.profile) && (c2 || slot.id === PC2_A1_ROOT_SOURCE_SLOT) &&
      (members.has(ROLE_KEY.O) || members.has(ROLE_KEY.S) ||
       ((c2 || tx.pc4Profile === PC4_O_PROFILE) && members.has(PC4_O_REF)) ||
       (c2 && members.has(PC4_REF_KEY.S)))) {
    reject("NO_CONTROLLER");
  }
  return executeLambdaObject(tx, frameId, slot);
}

export function createPC2A1Session(source, { registry = {} } = {}) {
  return sessionFromState(subjectivateNaturalJSON(source).state,registry);
}

function sessionFromState(state,registry) {
  const registryMap = registry instanceof Map
    ? new Map([...registry.entries()].map(([key, value]) => [key, cloneJSON(value)]))
    : new Map(sortedObjectEntries(registry).map(([key, value]) => [key, cloneJSON(value)]));
  const session = {
    state,
    sourceRoot: canonicalSourceRootFromState(state),
    registry: registryMap,
    namespace: new Map(),
    allocator: { N: 1, P: 1, F: 1 },
    host: { nextEntity: 1 }
  };
  assertCanonicalSourceRoot(session);
  return session;
}

export function snapshotPC2A1Session(session) {
  assertCanonicalSourceRoot(session);
  return JSON.stringify({
    state: serializeE1State(session.state),
    sourceRoot: [session.sourceRoot.sort, session.sourceRoot.id],
    registry: mapJSON(session.registry),
    namespace: [...session.namespace.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0),
    allocator: { ...session.allocator },
    host: { ...session.host },
    ...(session.numericTags ? {numericTags:mapJSON(session.numericTags),registryTags:mapJSON(session.registryTags)} : {})
  });
}

function rootExecutionDisposition(context) {
  const rootSlot = P(PC2_A1_ROOT_SOURCE_SLOT);
  const relation = requireRelation(context.state, rootSlot);
  if (relation.target.sort !== "N") reject("SOURCE_ROOT_NOT_JSON_NODE");
  const node = context.state.mo.nodes.get(relation.target.id);
  if (!node) reject("SOURCE_ROOT_MISSING");
  if (node.kind !== "object") return "DATA";

  const roleKeys = new Set();
  for (const [, member] of structuralRelations(context.state, relation.target)) {
    if (member.label.kind !== "key") continue;
    if (member.label.value === ROLE_KEY.O || member.label.value === ROLE_KEY.R || member.label.value === ROLE_KEY.S) {
      if (roleKeys.has(member.label.value)) reject("DUPLICATE_SOURCE_KEY");
      roleKeys.add(member.label.value);
    }
  }
  if (roleKeys.has(ROLE_KEY.R)) return "EXEC";
  if (roleKeys.has(ROLE_KEY.O) || roleKeys.has(ROLE_KEY.S)) return "NO_CONTROLLER";
  return "DATA";
}

export function executePC2A1(session) {
  const tx = beginTransaction(session);
  try {
    const sourceRoot = assertCanonicalSourceRoot(tx);
    const disposition = rootExecutionDisposition(tx);
    if (disposition === "DATA") {
      return {
        session,
        result: projectStateJSON(tx.state, sourceRoot),
        resultSlot: null,
        hostFrame: null,
        diagnostic: null,
        attemptedTrace: [],
        committedTrace: []
      };
    }
    if (disposition === "NO_CONTROLLER") reject("NO_CONTROLLER");
    const initial = appendJSON(tx, null, "run-result-null");
    const runtime = createRuntimeSlot(tx, initial, "run-result-slot");
    const hostFrame = createFrameTx(tx, {
      E: PC2_A1_ROOT_SOURCE_SLOT,
      O: runtime.id,
      R: runtime.id,
      S: runtime.id
    }, null, "host-frame");

    executeSlot(tx, hostFrame, P(PC2_A1_ROOT_SOURCE_SLOT));
    assertCanonicalSourceRoot(tx);
    const resultRelation = requireRelation(tx.state, runtime);
    const result = projectStateJSON(tx.state, resultRelation.target);
    const next = committedSession(tx);
    return {
      session: next,
      result,
      resultSlot: runtime,
      hostFrame,
      diagnostic: null,
      attemptedTrace: tx.attemptedTrace,
      committedTrace: tx.attemptedTrace.map(entry => cloneJSON(entry))
    };
  } catch (error) {
    if (!error?.diagnostic) throw error;
    return {
      session,
      result: null,
      resultSlot: null,
      hostFrame: null,
      diagnostic: error.diagnostic,
      attemptedTrace: tx.attemptedTrace,
      committedTrace: []
    };
  }
}

export function executePC2A2(session, { entry } = {}) {
  if (entry === undefined) return executePC2A1(session);
  return executeA2Family(session, entry, EXEC_PROFILE_A2);
}

export function executePC3S1(session, { entry } = {}) {
  return executeA2Family(session, entry, EXEC_PROFILE_PC3);
}

export function executePC3S2(session, { entry } = {}) {
  return executeA2Family(session, entry, EXEC_PROFILE_PC3_S2);
}

export function executePC3S3(session, {entry} = {}) {
  return executeA2Family(session,entry,EXEC_PROFILE_PC3_S3);
}

// S4 is isolated until the complete H/get/native-corpus gates pass.
export function executePC3S4(session, {entry, growthGrant,backend="reference",resourceProfile} = {}) {
  return executeA2Family(session, entry, EXEC_PROFILE_PC3_S4, growthGrant,backend,resourceProfile);
}

// Internal entry for the isolated deadline worker. Do not call synchronously
// from a host that needs cancellation. No operation-count rejection.
export function executePC3S4DeadlineCore(session,{growthGrant,materialization=4096,countOperations=false,clockProfile,clockRead,s6bProfile,pc4Profile}={}){
  if(!Number.isSafeInteger(materialization)||materialization<1||materialization>MAX_S5C_MATERIALIZATION||typeof countOperations!=="boolean")
    return {session,result:null,resultSlot:null,hostFrame:null,diagnostic:"INVALID_RESOURCE_PROFILE",attemptedTrace:[],committedTrace:[]};
  if((clockProfile!==undefined&&clockProfile!==S6_CLOCK)||(clockRead!==undefined&&clockProfile!==S6_CLOCK))
    return {session,result:null,resultSlot:null,hostFrame:null,diagnostic:"INVALID_CLOCK_PROFILE",attemptedTrace:[],committedTrace:[]};
  if(s6bProfile!==undefined&&s6bProfile!==S6B_PROFILE&&s6bProfile!==S6B_TEXT_PROFILE)
    return {session,result:null,resultSlot:null,hostFrame:null,diagnostic:"INVALID_S6B_PROFILE",attemptedTrace:[],committedTrace:[]};
  if(pc4Profile!==undefined&&pc4Profile!==PC4_O_PROFILE&&pc4Profile!==PC4_ROLE_PROFILE)
    return {session,result:null,resultSlot:null,hostFrame:null,diagnostic:"INVALID_PC4_PROFILE",attemptedTrace:[],committedTrace:[]};
  const read=clockRead===undefined?()=>Math.floor(globalThis.performance.now()*1000):clockRead;
  return executeA2Family(session,"EXEC",EXEC_PROFILE_PC3_S4,growthGrant,"indexed",undefined,{fuel:null,materialization,timed:true,countOperations,clockProfile,clockRead:read,s6bProfile,pc4Profile});
}

function recordS4Accounting(tx,status) {
  if(tx.profile!==EXEC_PROFILE_PC3_S4)return;
  const budget=tx.executionBudget;
  record(tx,{op:"execution-accounting",status,
    ...(budget.timed?{fuelLimit:null,fuelUsed:budget.countOperations?budget.operations:null,probeFuel:budget.countOperations?budget.probeFuel:null,realFuel:budget.countOperations?budget.operations-budget.probeFuel:null}:{fuelLimit:budget.limit,fuelUsed:budget.limit-budget.remaining,probeFuel:budget.probeFuel,realFuel:budget.limit-budget.remaining-budget.probeFuel}),
    materializationLimit:tx.materializationLimit,
    materialized:tx.materializationLimit-tx.materializationRemaining,
    probeMaterialized:budget.probeMaterialized});
}

function executeA2Family(session, entry, profile, growthGrant,backend="reference",resourceProfile,deadlineResources) {
  if(backend!=="reference"&&backend!=="indexed"){
    return {session,result:null,resultSlot:null,hostFrame:null,diagnostic:"INVALID_EXECUTION_BACKEND",attemptedTrace:[],committedTrace:[]};
  }
  if (entry !== "EXEC") {
    return {
      session,
      result: null,
      resultSlot: null,
      hostFrame: null,
      diagnostic: "INVALID_EXECUTION_ENTRY",
      attemptedTrace: [],
      committedTrace: []
    };
  }

  const resources=deadlineResources??admitResourceProfile(resourceProfile,backend);
  if(!resources)return {session,result:null,resultSlot:null,hostFrame:null,diagnostic:"INVALID_RESOURCE_PROFILE",attemptedTrace:[],committedTrace:[]};
  const tx = beginTransaction(session, { profile,backend,resources });
  if(resources.clockProfile){tx.clockProfile=resources.clockProfile;tx.clockRead=resources.clockRead;}
  if(resources.s6bProfile)tx.s6bProfile=resources.s6bProfile;
  if(resources.pc4Profile)tx.pc4Profile=resources.pc4Profile;
  try {
    if (isS3Family(profile) && !tx.numericTags) reject("NUMERIC_METADATA_REQUIRED");
    if (profile === EXEC_PROFILE_PC3_S4 && growthGrant !== undefined) {
      if (!growthGrant || typeof growthGrant!=="object" ||
          !Object.values(growthGrant).every(id => typeof id === "string" && id.length > 0))
        reject("GET_GROWTH_GRANT_INVALID");
      const keys=Object.keys(growthGrant).sort().join(",");
      if(keys==="iteratorAddress,targetAddress")deferredGrowthPaths(growthGrant);
      else if(keys!=="iterator,owner,slot" ||
          tx.state.mo.relations.get(growthGrant.slot)?.target?.sort !== "N" ||
          tx.state.mo.relations.get(growthGrant.slot)?.target?.id !== growthGrant.owner ||
          !tx.state.mo.relations.has(growthGrant.iterator))
        reject("GET_GROWTH_GRANT_INVALID");
      tx.growthGrant = {...growthGrant};
    }
    assertCanonicalSourceRoot(tx);
    const initial = appendJSON(tx, null, "a2-run-result-null");
    const runtime = createRuntimeSlot(tx, initial, "a2-run-result-slot");
    const hostFrame = createFrameTx(tx, {
      E: PC2_A1_ROOT_SOURCE_SLOT,
      O: runtime.id,
      R: runtime.id,
      S: runtime.id
    }, null, "a2-host-frame");

    executeSlot(tx, hostFrame, P(PC2_A1_ROOT_SOURCE_SLOT));
    assertCanonicalSourceRoot(tx);
    const resultRelation = requireRelation(tx.state, runtime);
    const result = projectStateJSON(tx.state, resultRelation.target);
    recordS4Accounting(tx,"OK");
    const accounting=indexedAccounting(tx,true);
    const next = committedSession(tx);
    return {
      session: next,
      result,
      resultSlot: runtime,
      hostFrame,
      diagnostic: null,
      attemptedTrace: tx.attemptedTrace,
      committedTrace: tx.attemptedTrace.map(entry => cloneJSON(entry)),
      ...accounting
    };
  } catch (error) {
    if(error instanceof S6bUserThrow&&tx.s6bProfile)error=new PC2A1Reject("USER_THROW_UNCAUGHT");
    if (!error?.diagnostic) throw error;
    recordS4Accounting(tx,"REJECT");
    return {
      session,
      result: null,
      resultSlot: null,
      hostFrame: null,
      diagnostic: error.diagnostic,
      attemptedTrace: tx.attemptedTrace,
      committedTrace: [],
      ...indexedAccounting(tx,false)
    };
  }
}
