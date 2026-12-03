export const JSON_NODE_KINDS = new Set(["null", "boolean", "number", "string", "array", "object"]);
const NODE_KINDS = new Set([...JSON_NODE_KINDS, "entity"]);
const LABEL_KINDS = new Set(["key", "index", "role", "tag"]);

class Reject extends Error {
  constructor(diagnostic, message = diagnostic) {
    super(message);
    this.name = "MOReject";
    this.diagnostic = diagnostic;
  }
}

export function reject(diagnostic, message) {
  throw new Reject(diagnostic, message);
}

function requireId(id) {
  if (typeof id !== "string" || id.length === 0 || id.includes("\0")) {
    reject("INVALID_ID", "Semantic IDs must be non-empty strings without NUL");
  }
  return id;
}

export function cloneJSON(value, depth = 0) {
  if (depth > 128) reject("INVALID_PAYLOAD", "Payload is too deep");
  if (value === null || typeof value === "boolean" || typeof value === "string") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) reject("INVALID_PAYLOAD", "Number payload must be finite");
    return Object.is(value, -0) ? 0 : value;
  }
  if (Array.isArray(value)) return value.map(item => cloneJSON(item, depth + 1));
  if (typeof value === "object" && value !== null && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
    const out = {};
    for (const key of Object.keys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !Object.hasOwn(descriptor, "value")) reject("INVALID_PAYLOAD", "JSON payload properties must be own data properties");
      Object.defineProperty(out, key, {
        value: cloneJSON(descriptor.value, depth + 1),
        writable: true,
        enumerable: true,
        configurable: true
      });
    }
    return out;
  }
  reject("INVALID_PAYLOAD", "Payload must be strict JSON data");
}

function cloneActionForRecord(action) {
  if (!action || typeof action !== "object" || Array.isArray(action)) return null;
  const out = {};
  for (const key of Object.keys(action).sort()) {
    if (action[key] === undefined) continue;
    try {
      Object.defineProperty(out, key, {
        value: cloneJSON(action[key]),
        writable: true,
        enumerable: true,
        configurable: true
      });
    } catch (error) {
      if (!(error instanceof Reject)) throw error;
    }
  }
  return out;
}

export function jsonEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => jsonEqual(v, b[i]));
  }
  if (typeof a === "object") {
    const ak = Object.keys(a).sort();
    const bk = Object.keys(b).sort();
    return ak.length === bk.length && ak.every((k, i) => k === bk[i] && jsonEqual(a[k], b[k]));
  }
  return false;
}

export function N(id) {
  return Object.freeze({ sort: "N", id: requireId(id) });
}

export function P(id) {
  return Object.freeze({ sort: "P", id: requireId(id) });
}

export function Key(value) {
  if (typeof value !== "string") reject("INVALID_LABEL", "Key labels require a string");
  return Object.freeze({ kind: "key", value });
}

export function Index(value) {
  if (!Number.isSafeInteger(value) || value < 0) reject("INVALID_LABEL", "Index labels require a non-negative safe integer");
  return Object.freeze({ kind: "index", value });
}

export function Role(value) {
  if (typeof value !== "string" || value.length === 0) reject("INVALID_LABEL", "Role labels require a non-empty string");
  return Object.freeze({ kind: "role", value });
}

export function Tag(value) {
  if (typeof value !== "string" || value.length === 0) reject("INVALID_LABEL", "Tag labels require a non-empty string");
  return Object.freeze({ kind: "tag", value });
}

function normalizeLabel(label) {
  if (!label || typeof label !== "object" || !LABEL_KINDS.has(label.kind)) reject("INVALID_LABEL");
  if (label.kind === "key") return Key(label.value);
  if (label.kind === "index") return Index(label.value);
  if (label.kind === "role") return Role(label.value);
  return Tag(label.value);
}

export function sameLabel(a, b) {
  return a.kind === b.kind && a.value === b.value;
}

function endpointKey(endpoint) {
  return `${endpoint.sort}:${endpoint.id}`;
}

export function normalizeEndpoint(endpoint) {
  if (!endpoint || typeof endpoint !== "object" || (endpoint.sort !== "N" && endpoint.sort !== "P")) reject("INVALID_ENDPOINT");
  return endpoint.sort === "N" ? N(endpoint.id) : P(endpoint.id);
}

export function sameEndpoint(a, b) {
  return a.sort === b.sort && a.id === b.id;
}

function endpointExists(state, endpoint) {
  return endpoint.sort === "N" ? state.nodes.has(endpoint.id) : state.relations.has(endpoint.id);
}

export function normalizeNode(kind, payload) {
  if (!NODE_KINDS.has(kind)) reject("INVALID_NODE_KIND");
  if (kind === "null") {
    if (payload !== undefined && payload !== null) reject("INVALID_PAYLOAD");
    return { kind, payload: null };
  }
  if (kind === "boolean") {
    if (typeof payload !== "boolean") reject("INVALID_PAYLOAD");
    return { kind, payload };
  }
  if (kind === "number") {
    if (typeof payload !== "number" || !Number.isFinite(payload)) reject("INVALID_PAYLOAD");
    return { kind, payload: Object.is(payload, -0) ? 0 : payload };
  }
  if (kind === "string") {
    if (typeof payload !== "string") reject("INVALID_PAYLOAD");
    return { kind, payload };
  }
  if (kind === "array" || kind === "object") {
    if (payload !== undefined && payload !== null) reject("INVALID_PAYLOAD");
    return { kind, payload: null };
  }
  return { kind, payload: cloneJSON(payload ?? null) };
}

export function createMOState() {
  return {
    nodes: new Map(),
    relations: new Map(),
    roots: [],
    used: { N: new Set(), P: new Set() }
  };
}

export function cloneMOState(state) {
  return {
    nodes: new Map([...state.nodes].map(([id, node]) => [id, { kind: node.kind, payload: cloneJSON(node.payload) }])),
    relations: new Map([...state.relations].map(([id, relation]) => [id, {
      owner: normalizeEndpoint(relation.owner),
      label: normalizeLabel(relation.label),
      bound: relation.bound,
      target: relation.bound ? normalizeEndpoint(relation.target) : null
    }])),
    roots: state.roots.map(normalizeEndpoint),
    used: { N: new Set(state.used.N), P: new Set(state.used.P) }
  };
}

export function validateMOState(state) {
  if (!(state?.nodes instanceof Map) || !(state?.relations instanceof Map) || !(state?.used?.N instanceof Set) || !(state?.used?.P instanceof Set) || !Array.isArray(state.roots)) {
    reject("INVALID_STATE_SHAPE");
  }
  for (const id of state.used.N) requireId(id);
  for (const id of state.used.P) requireId(id);
  for (const [id, node] of state.nodes) {
    requireId(id);
    const normalized = normalizeNode(node.kind, node.payload);
    if (!jsonEqual(node.payload, normalized.payload)) reject("NON_CANONICAL_PAYLOAD");
    if (!state.used.N.has(id)) reject("LIVE_ID_NOT_USED");
  }
  for (const [id, relation] of state.relations) {
    requireId(id);
    if (!state.used.P.has(id)) reject("LIVE_ID_NOT_USED");
    const owner = normalizeEndpoint(relation.owner);
    if (!endpointExists(state, owner)) reject("DANGLING_OWNER");
    normalizeLabel(relation.label);
    if (typeof relation.bound !== "boolean") reject("INVALID_RELATION_SHAPE");
    if (relation.bound) {
      const target = normalizeEndpoint(relation.target);
      if (!endpointExists(state, target)) reject("DANGLING_TARGET");
    } else if (relation.target !== null && relation.target !== undefined) {
      reject("INVALID_RELATION_SHAPE");
    }
  }
  const rootKeys = new Set();
  for (const root of state.roots) {
    const normalized = normalizeEndpoint(root);
    if (!endpointExists(state, normalized)) reject("DANGLING_ROOT");
    const key = endpointKey(normalized);
    if (rootKeys.has(key)) reject("DUPLICATE_ROOT");
    rootKeys.add(key);
  }
  return true;
}

function liveSets(state) {
  return { N: new Set(state.nodes.keys()), P: new Set(state.relations.keys()) };
}

function persistence(before, after) {
  const out = { N: [], P: [] };
  for (const sort of ["N", "P"]) {
    const a = sort === "N" ? before.nodes : before.relations;
    const b = sort === "N" ? after.nodes : after.relations;
    for (const id of [...a.keys()].sort()) if (b.has(id)) out[sort].push([id, id]);
  }
  return out;
}

function birthDeath(before, after) {
  const b = liveSets(before);
  const a = liveSets(after);
  const born = { N: [], P: [] };
  const dead = { N: [], P: [] };
  for (const sort of ["N", "P"]) {
    for (const id of [...a[sort]].sort()) if (!b[sort].has(id)) born[sort].push(id);
    for (const id of [...b[sort]].sort()) if (!a[sort].has(id)) dead[sort].push(id);
  }
  return { born, dead };
}

export function identityPersistence(state) {
  return persistence(state, state);
}

function relationReferences(state, endpoint, exceptRelationId = null) {
  const refs = [];
  for (const [id, relation] of state.relations) {
    if (id === exceptRelationId) continue;
    if (sameEndpoint(relation.owner, endpoint) || (relation.bound && sameEndpoint(relation.target, endpoint))) refs.push(id);
  }
  return refs;
}

function rootReferences(state, endpoint) {
  return state.roots.some(root => sameEndpoint(root, endpoint));
}

function applyAction(draft, action, references = relationReferences) {
  if (!action || typeof action !== "object" || typeof action.op !== "string") reject("INVALID_ACTION");
  switch (action.op) {
    case "createNode": {
      const id = requireId(action.id);
      if (draft.used.N.has(id)) reject("NO_RESURRECTION");
      const node = normalizeNode(action.kind, action.payload);
      draft.used.N.add(id);
      draft.nodes.set(id, node);
      return N(id);
    }
    case "deleteNode": {
      const id = requireId(action.id);
      if (!draft.nodes.has(id)) reject("MISSING_NODE");
      const endpoint = N(id);
      if (rootReferences(draft, endpoint)) reject("ROOT_CONFLICT");
      if (references(draft, endpoint).length) reject("NODE_REFERENCED");
      draft.nodes.delete(id);
      return endpoint;
    }
    case "createRelation": {
      const id = requireId(action.id);
      if (draft.used.P.has(id)) reject("NO_RESURRECTION");
      const owner = normalizeEndpoint(action.owner);
      if (!endpointExists(draft, owner)) reject("MISSING_OWNER");
      const label = normalizeLabel(action.label);
      const bound = action.target !== undefined && action.target !== null;
      const target = bound ? normalizeEndpoint(action.target) : null;
      if (bound && !endpointExists(draft, target)) reject("MISSING_TARGET");
      draft.used.P.add(id);
      draft.relations.set(id, { owner, label, bound, target });
      return P(id);
    }
    case "deleteRelation": {
      const id = requireId(action.id);
      if (!draft.relations.has(id)) reject("MISSING_RELATION");
      const endpoint = P(id);
      if (rootReferences(draft, endpoint)) reject("ROOT_CONFLICT");
      if (references(draft, endpoint, id).length) reject("RELATION_REFERENCED");
      draft.relations.delete(id);
      return endpoint;
    }
    case "relabelRelation": {
      const id = requireId(action.id);
      const relation = draft.relations.get(id);
      if (!relation) reject("MISSING_RELATION");
      const next = normalizeLabel(action.label);
      if (sameLabel(relation.label, next)) return P(id);
      draft.relations.set(id, { ...relation, label: next });
      return P(id);
    }
    case "moveRelation": {
      const id = requireId(action.id);
      const relation = draft.relations.get(id);
      if (!relation) reject("MISSING_RELATION");
      const owner = normalizeEndpoint(action.owner);
      if (!endpointExists(draft, owner)) reject("MISSING_OWNER");
      const label = action.label === undefined ? relation.label : normalizeLabel(action.label);
      if (sameEndpoint(relation.owner, owner) && sameLabel(relation.label, label)) return P(id);
      draft.relations.set(id, { ...relation, owner, label });
      return P(id);
    }
    case "rebindRelation": {
      const id = requireId(action.id);
      const relation = draft.relations.get(id);
      if (!relation) reject("MISSING_RELATION");
      if (action.target === undefined || action.target === null) {
        if (!relation.bound) return P(id);
        draft.relations.set(id, { ...relation, bound: false, target: null });
        return P(id);
      }
      const target = normalizeEndpoint(action.target);
      if (!endpointExists(draft, target)) reject("MISSING_TARGET");
      if (relation.bound && sameEndpoint(relation.target, target)) return P(id);
      draft.relations.set(id, { ...relation, bound: true, target });
      return P(id);
    }
    case "setNode": {
      const id = requireId(action.id);
      const current = draft.nodes.get(id);
      if (!current) reject("MISSING_NODE");
      const next = normalizeNode(action.kind, action.payload);
      if (current.kind === next.kind && jsonEqual(current.payload, next.payload)) return N(id);
      draft.nodes.set(id, next);
      return N(id);
    }
    case "setRoots": {
      if (!Array.isArray(action.roots)) reject("INVALID_ROOTS");
      const roots = action.roots.map(normalizeEndpoint);
      for (const root of roots) if (!endpointExists(draft, root)) reject("DANGLING_ROOT");
      const keys = roots.map(endpointKey);
      if (new Set(keys).size !== keys.length) reject("DUPLICATE_ROOT");
      draft.roots = roots;
      return roots;
    }
    case "reassert": {
      const oldId = requireId(action.id);
      const freshId = requireId(action.freshId);
      const relation = draft.relations.get(oldId);
      if (!relation) reject("MISSING_RELATION");
      if (draft.used.P.has(freshId)) reject("NO_RESURRECTION");
      const oldEndpoint = P(oldId);
      if (rootReferences(draft, oldEndpoint) || references(draft, oldEndpoint, oldId).length) reject("RELATION_REFERENCED");
      draft.used.P.add(freshId);
      draft.relations.set(freshId, {
        owner: normalizeEndpoint(relation.owner),
        label: normalizeLabel(relation.label),
        bound: relation.bound,
        target: relation.bound ? normalizeEndpoint(relation.target) : null
      });
      draft.relations.delete(oldId);
      return P(freshId);
    }
    default:
      reject("UNKNOWN_OPERATION");
  }
}

export function executeMO(state, action) {
  validateMOState(state);
  const draft = cloneMOState(state);
  try {
    const returnValue = applyAction(draft, action);
    validateMOState(draft);
    const delta = birthDeath(state, draft);
    const semanticChange = serializeLosslessMO(state) !== serializeLosslessMO(draft);
    return {
      state: draft,
      persistence: persistence(state, draft),
      outcome: { status: "OK", diagnostic: null, return: returnValue, semanticChange },
      ...delta
    };
  } catch (error) {
    if (!(error instanceof Reject)) throw error;
    return {
      state,
      persistence: identityPersistence(state),
      outcome: { status: "REJECT", diagnostic: error.diagnostic, return: null, semanticChange: false },
      born: { N: [], P: [] },
      dead: { N: [], P: [] }
    };
  }
}

export function executeMOSequence(state, actions) {
  let current = state;
  const history = [];
  for (const action of actions) {
    const transition = executeMO(current, action);
    history.push({ action: cloneActionForRecord(action), persistence: transition.persistence, outcome: transition.outcome, born: transition.born, dead: transition.dead });
    current = transition.state;
    if (transition.outcome.status === "REJECT") break;
  }
  return { state: current, history };
}

export function executeMOAtomically(state, actions) {
  let current = state;
  const trace = [];
  for (const action of actions) {
    const transition = executeMO(current, action);
    trace.push({ action: cloneActionForRecord(action), persistence: transition.persistence, outcome: transition.outcome, born: transition.born, dead: transition.dead });
    if (transition.outcome.status === "REJECT") {
      return {
        state,
        persistence: identityPersistence(state),
        outcome: { status: "REJECT", diagnostic: transition.outcome.diagnostic, return: null, semanticChange: false },
        born: { N: [], P: [] },
        dead: { N: [], P: [] },
        trace: []
      };
    }
    current = transition.state;
  }
  const delta = birthDeath(state, current);
  return {
    state: current,
    persistence: persistence(state, current),
    outcome: { status: "OK", diagnostic: null, return: null, semanticChange: serializeLosslessMO(state) !== serializeLosslessMO(current) },
    ...delta,
    trace
  };
}

// PC3-S5A: a compact, explicitly admitted creation-only transaction.
// The same R0 applyAction establishes validity after each admitted action:
// births cannot invalidate an existing reference, and setRoots checks all
// endpoints and uniqueness. The final state is validated as a second check.
// This API intentionally does not produce the reference per-action trace.
const CREATION_BATCH_OPS = new Set(["createNode","createRelation","setRoots"]);
export function executeMOCreationBatch(state, actions) {
  validateMOState(state);
  const inputActions = Array.isArray(actions) ? actions.length : null;
  const receipt = (attempted,committed,rejectedAt,refusedAt=null) =>
    ({format:"mo-creation-batch/1",inputActions,attempted,committed,rejectedAt,refusedAt});
  const refuse = index => ({admission:"OUT_OF_SCOPE",state,outcome:null,
    persistence:null,born:null,dead:null,receipt:receipt(0,0,null,index)});
  if (!Array.isArray(actions)) return refuse(null);
  for (let i=0;i<actions.length;i++) {
    const a=actions[i];
    if (!a || (Object.getPrototypeOf(a)!==Object.prototype && Object.getPrototypeOf(a)!==null) ||
        !Object.hasOwn(a,"op") || !Object.values(Object.getOwnPropertyDescriptors(a)).every(d=>Object.hasOwn(d,"value")) ||
        !CREATION_BATCH_OPS.has(a.op)) return refuse(i);
  }
  if (!actions.length) return {admission:"ADMITTED",state,
    outcome:{status:"OK",diagnostic:null,return:null,semanticChange:false},
    persistence:identityPersistence(state),born:{N:[],P:[]},dead:{N:[],P:[]},receipt:receipt(0,0,null)};
  const draft=cloneMOState(state);
  for (let i=0;i<actions.length;i++) {
    try { applyAction(draft,actions[i]); }
    catch (error) {
      if (!(error instanceof Reject)) throw error;
      return {admission:"ADMITTED",state,
        outcome:{status:"REJECT",diagnostic:error.diagnostic,return:null,semanticChange:false},
        persistence:identityPersistence(state),born:{N:[],P:[]},dead:{N:[],P:[]},receipt:receipt(i+1,0,i)};
    }
  }
  // An invariant failure here is an implementation failure, not a new
  // semantic rejection with an invented per-action ordinal.
  validateMOState(draft);
  const delta=birthDeath(state,draft);
  const rootsChanged=state.roots.length!==draft.roots.length ||
    state.roots.some((root,i)=>!sameEndpoint(root,draft.roots[i]));
  const semanticChange=delta.born.N.length>0 || delta.born.P.length>0 || rootsChanged;
  return {admission:"ADMITTED",state:draft,
    persistence:persistence(state,draft),
    outcome:{status:"OK",diagnostic:null,return:null,semanticChange},...delta,
    receipt:receipt(actions.length,actions.length,null)};
}

// S5B1: reversible private transaction on the same explicit N/P state.
// Only ordinary data records and known R0 operations are admitted.
// No state/record aliases escape the transaction; observation boundaries
// reconstruct ordinary Maps in original insertion order.
const TRANSACTION_OPS = new Set([
  "createNode","deleteNode","createRelation","deleteRelation","relabelRelation",
  "moveRelation","rebindRelation","setNode","setRoots","reassert"
]);
function admittedTransactionAction(a) {
  return a !== null && typeof a === "object" &&
    (Object.getPrototypeOf(a)===Object.prototype || Object.getPrototypeOf(a)===null) &&
    Object.hasOwn(a,"op") && Object.values(Object.getOwnPropertyDescriptors(a)).every(d=>Object.hasOwn(d,"value")) &&
    TRANSACTION_OPS.has(a.op);
}
const emptyDelta = () => ({born:{N:[],P:[]},dead:{N:[],P:[]}});
class ReversibleMOTransaction {
  #state; #draft; #order; #next; #owners=new Map(); #targets=new Map(); #coordinates=new Map();
  #journal=[]; #marks=[]; #closed=false;
  // Optional derived, positive-only JSON admission proof. Never serialized.
  #jsonCertificates=null;
  #jsonCounts={seedNodes:0,seedEdges:0,seedHits:0,checks:0,hits:0,misses:0,
    nodes:0,edges:0,childHits:0,invalidated:0,reverseEdges:0,leafChecks:0,
    leafEdges:0,leafBirths:0,safeRebinds:0};
  #counts={attempted:0,ok:0,rejected:0,refused:0,undoneRecords:0,savepoints:0,fullClones:1,snapshots:0,fullValidations:1,pointReads:0,usedReads:0,rootReads:0,coordinateReads:0,incidenceReads:0,relationRecordsRead:0,baselineReads:0,baselineUsedReads:0,baselineRootReads:0,baselinePreimages:0};
  constructor(state) {
    validateMOState(state);
    this.#state=cloneMOState(state);
    this.#order={N:new Map(),P:new Map()};this.#next={N:0,P:0};
    for(const sort of ["N","P"])for(const id of this.#map(sort).keys())this.#order[sort].set(id,this.#next[sort]++);
    for(const [id,r] of this.#state.relations)this.#index(id,r,true);
    const facade=sort=>({
      has:id=>this.#map(sort).has(id),get:id=>this.#map(sort).get(id),
      set:(id,value)=>this.#write(sort,id,value),delete:id=>this.#write(sort,id,undefined)
    });
    const used=sort=>({has:id=>this.#state.used[sort].has(id),add:id=>this.#addUsed(sort,id)});
    const self=this;
    this.#draft={nodes:facade("N"),relations:facade("P"),used:{N:used("N"),P:used("P")},
      get roots(){return self.#state.roots;},set roots(value){self.#setRoots(value);}};
  }
  #open(){if(this.#closed)throw new Error("MO_TRANSACTION_CLOSED");}
  #map(sort){return sort==="N"?this.#state.nodes:this.#state.relations;}
  #coordinateKey(owner,label){
    return JSON.stringify([owner.sort,owner.id,label.kind,label.value]);
  }
  #index(id,r,add){
    const entry=(index,key)=>{
      if(add){
        if(!index.has(key))index.set(key,new Set());
        index.get(key).add(id);
      }else{
        const ids=index.get(key);ids.delete(id);
        if(!ids.size)index.delete(key);
      }
    };
    entry(this.#owners,endpointKey(r.owner));
    if(r.bound)entry(this.#targets,endpointKey(r.target));
    entry(this.#coordinates,this.#coordinateKey(r.owner,r.label));
  }
  #structural(r){
    return r!==undefined&&r.owner.sort==="N"&&(r.label.kind==="key"||r.label.kind==="index");
  }
  #invalidateJSON(id){
    const pending=[id];
    while(pending.length){
      const current=pending.pop();
      if(!this.#jsonCertificates.delete(current))continue;
      this.#jsonCounts.invalidated++;
      for(const p of this.#targets.get(endpointKey(N(current)))??[]){
        this.#jsonCounts.reverseEdges++;
        const r=this.#state.relations.get(p);
        if(this.#structural(r))pending.push(r.owner.id);
      }
    }
  }
  #maintainJSON(sort,id,old,value){
    if(!this.#jsonCertificates)return;
    if(sort==="N"){
      this.#invalidateJSON(id);
      return;
    }
    const a=this.#structural(old),b=this.#structural(value);
    if(!a&&!b)return;
    // A valid container retaining its coordinate and replacing a child
    // by a proven leaf cannot gain a cycle, a shape defect or height.
    if(a&&b&&sameEndpoint(old.owner,value.owner)&&sameLabel(old.label,value.label)&&
       old.bound&&old.target.sort==="N"&&value.bound&&value.target.sort==="N"&&
       value.target.id!==value.owner.id&&this.#jsonCertificates.has(value.owner.id)&&
       this.#jsonCertificates.get(value.target.id)?.height===1){
      this.#jsonCounts.safeRebinds++;
      return;
    }
    if(a)this.#invalidateJSON(old.owner.id);
    if(b)this.#invalidateJSON(value.owner.id);
  }
  #seedLeaf(id,value){
    if(!this.#jsonCertificates||!value||!JSON_NODE_KINDS.has(value.kind))return;
    this.#jsonCounts.leafChecks++;
    for(const p of this.#owners.get(endpointKey(N(id)))??[]){
      this.#jsonCounts.leafEdges++;
      if(this.#structural(this.#state.relations.get(p)))return;
    }
    this.#jsonCertificates.set(id,{kind:value.kind,length:value.kind==="array"?0:null,height:1});
    this.#jsonCounts.leafBirths++;
  }
  #certifyJSON(id,active,failed,depth,seed){
    // Refusal is not a diagnostic. In particular this bound does not
    // restrict the domain of the ordinary JSON visitor.
    if(active.has(id)||failed.has(id)||depth>=128)return null;
    const cached=this.#jsonCertificates.get(id);
    if(cached){
      this.#jsonCounts[seed?"seedHits":"childHits"]++;
      return cached;
    }
    this.#jsonCounts[seed?"seedNodes":"nodes"]++;
    const node=this.#state.nodes.get(id);
    if(!node||!JSON_NODE_KINDS.has(node.kind)){failed.add(id);return null;}
    const fail=()=>{failed.add(id);return null;};
    const array=node.kind==="array",object=node.kind==="object";
    const seen=new Set();let height=1,maxIndex=-1;
    active.add(id);
    try{
      for(const p of this.#owners.get(endpointKey(N(id)))??[]){
        this.#jsonCounts[seed?"seedEdges":"edges"]++;
        const r=this.#state.relations.get(p);
        if(!this.#structural(r))continue;
        if(!array&&!object)return fail();
        if(r.label.kind!==(array?"index":"key")||!r.bound||r.target.sort!=="N"||seen.has(r.label.value))return fail();
        seen.add(r.label.value);
        if(array)maxIndex=Math.max(maxIndex,r.label.value);
        const child=this.#certifyJSON(r.target.id,active,failed,depth+1,seed);
        if(!child)return fail();
        height=Math.max(height,1+child.height);
        if(height>128)return fail();
      }
      if(array&&maxIndex!==seen.size-1)return fail();
      const proof={kind:node.kind,length:array?seen.size:null,height};
      this.#jsonCertificates.set(id,proof);
      return proof;
    }finally{active.delete(id);}
  }
  prepareJSONAdmission(){
    this.#open();
    if(this.#jsonCertificates)throw new Error("JSON_ADMISSION_ALREADY_PREPARED");
    this.#jsonCertificates=new Map();
    const failed=new Set(),active=new Set();
    for(const id of this.#state.nodes.keys())this.#certifyJSON(id,active,failed,0,true);
  }
  readJSONAdmission(endpoint){
    this.#open();
    const ep=normalizeEndpoint(endpoint);
    this.#jsonCounts.checks++;
    if(!this.#jsonCertificates||ep.sort!=="N"){
      this.#jsonCounts.misses++;
      return null;
    }
    let proof=this.#jsonCertificates.get(ep.id);
    if(proof)this.#jsonCounts.hits++;
    else{
      this.#jsonCounts.misses++;
      proof=this.#certifyJSON(ep.id,new Set(),new Set(),0,false);
    }
    return proof?{...proof}:null;
  }
  #rawWrite(sort,id,value,rank){
    const map=this.#map(sort),old=map.get(id);
    this.#maintainJSON(sort,id,old,value);
    if(sort==="P"&&old!==undefined)this.#index(id,old,false);
    if(value===undefined){map.delete(id);this.#order[sort].delete(id);}
    else{
      map.set(id,value);this.#order[sort].set(id,rank);
      if(sort==="P")this.#index(id,value,true);
      else this.#seedLeaf(id,value);
    }
  }
  #write(sort,id,value){
    const old=this.#map(sort).get(id),rank=this.#order[sort].get(id);
    for(const mark of this.#marks)if(mark.baseline&&!mark.baseline.records[sort].has(id)){
      mark.baseline.records[sort].set(id,old);this.#counts.baselinePreimages++;
    }
    this.#journal.push({kind:"record",sort,id,old,rank});
    this.#rawWrite(sort,id,value,value===undefined?undefined:rank??this.#next[sort]++);
  }
  #addUsed(sort,id){
    if(!this.#state.used[sort].has(id)){
      for(const mark of this.#marks)if(mark.baseline&&!mark.baseline.added[sort].has(id)){
        mark.baseline.added[sort].add(id);this.#counts.baselinePreimages++;
      }
      this.#journal.push({kind:"used",sort,id});
      this.#state.used[sort].add(id);
    }
  }
  #setRoots(roots){
    const old=this.#state.roots;
    if(old.length===roots.length&&old.every((ep,i)=>sameEndpoint(ep,roots[i])))return;
    for(const mark of this.#marks)if(mark.baseline&&mark.baseline.roots===undefined){
      mark.baseline.roots=old;this.#counts.baselinePreimages++;
    }
    this.#journal.push({kind:"roots",old});
    this.#state.roots=roots;
  }
  #position(){return {offset:this.#journal.length,next:{...this.#next}};}
  #rewind(pos){
    for(let i=this.#journal.length-1;i>=pos.offset;i--){
      const e=this.#journal[i];
      if(e.kind==="record")this.#rawWrite(e.sort,e.id,e.old,e.rank);
      else if(e.kind==="used")this.#state.used[e.sort].delete(e.id);
      else this.#state.roots=e.old;
      this.#counts.undoneRecords++;
    }
    this.#journal.length=pos.offset;this.#next={...pos.next};
  }
  #discardIfUnmarked(){if(!this.#marks.length)this.#journal.length=0;}
  #references(_draft,ep,except=null){
    const k=endpointKey(ep),ids=new Set(this.#owners.get(k)??[]);
    for(const id of this.#targets.get(k)??[])ids.add(id);
    ids.delete(except);return [...ids];
  }
  #postcheck(action){
    // Unlike ordinary births, R0 reassert may delete the old P that
    // occurs as the new relation's own owner/target. Preserve validator
    // order (owner before target) and discard the tentative new used ID.
    if(action.op==="reassert"){
      const r=this.#state.relations.get(action.freshId);
      if(!endpointExists(this.#state,r.owner))reject("DANGLING_OWNER");
      if(r.bound&&!endpointExists(this.#state,r.target))reject("DANGLING_TARGET");
    }
  }
  apply(action){
    this.#open();
    if(!admittedTransactionAction(action)){
      this.#counts.refused++;
      return {admission:"OUT_OF_SCOPE",outcome:null,born:null,dead:null};
    }
    const pos=this.#position();this.#counts.attempted++;
    try{
      const ret=applyAction(this.#draft,action,(...args)=>this.#references(...args));
      this.#postcheck(action);
      const delta=emptyDelta(),touched=new Map();
      for(let i=pos.offset;i<this.#journal.length;i++){
        const e=this.#journal[i];
        if(e.kind!=="record")continue;
        const key=endpointKey({sort:e.sort,id:e.id});
        if(!touched.has(key))touched.set(key,e);
      }
      for(const e of touched.values()){
        const live=this.#map(e.sort).has(e.id);
        if(e.old===undefined&&live)delta.born[e.sort].push(e.id);
        if(e.old!==undefined&&!live)delta.dead[e.sort].push(e.id);
      }
      for(const sort of ["N","P"]){delta.born[sort].sort();delta.dead[sort].sort();}
      const outcome={status:"OK",diagnostic:null,return:cloneJSON(ret),semanticChange:this.#journal.length!==pos.offset};
      this.#counts.ok++;this.#discardIfUnmarked();
      return {admission:"ADMITTED",outcome,...delta};
    }catch(error){
      this.#rewind(pos);this.#discardIfUnmarked();
      if(!(error instanceof Reject))throw error;
      this.#counts.rejected++;
      return {admission:"ADMITTED",outcome:{status:"REJECT",diagnostic:error.diagnostic,return:null,semanticChange:false},...emptyDelta()};
    }
  }
  savepoint({retainBaseline=false,canonicalOrder=false}={}){
    this.#open();
    const token=Object.freeze({});
    const mark={token,...this.#position(),canonicalOrder};
    if(retainBaseline)mark.baseline={records:{N:new Map(),P:new Map()},added:{N:new Set(),P:new Set()},roots:undefined};
    this.#marks.push(mark);this.#counts.savepoints++;
    return token;
  }
  #baseline(token){
    this.#open();
    const mark=this.#marks.find(m=>m.token===token);
    if(!mark?.baseline)throw new Error("MO_BASELINE_REQUIRED");
    return mark.baseline;
  }
  readAt(token,endpoint){
    const baseline=this.#baseline(token),ep=normalizeEndpoint(endpoint),records=baseline.records[ep.sort];
    this.#counts.baselineReads++;
    const value=records.has(ep.id)?records.get(ep.id):this.#map(ep.sort).get(ep.id);
    return value===undefined?undefined:cloneJSON(value);
  }
  hasUsedAt(token,endpoint){
    const baseline=this.#baseline(token),ep=normalizeEndpoint(endpoint);
    this.#counts.baselineUsedReads++;
    return !baseline.added[ep.sort].has(ep.id)&&this.#state.used[ep.sort].has(ep.id);
  }
  readRootsAt(token){
    const baseline=this.#baseline(token);
    this.#counts.baselineRootReads++;
    return cloneJSON(baseline.roots??this.#state.roots);
  }
  #canonicalMark(){return this.#marks.findLast(m=>m.canonicalOrder);}
  #compareRank(sort,a,b){
    const ra=this.#order[sort].get(a),rb=this.#order[sort].get(b),mark=this.#canonicalMark();
    if(mark){
      const oldA=ra<mark.next[sort],oldB=rb<mark.next[sort];
      if(oldA!==oldB)return oldA?-1:1;
      if(oldA)return a.localeCompare(b)||ra-rb;
    }
    return ra-rb;
  }
  #top(token){
    this.#open();
    const pos=this.#marks.at(-1);
    if(!pos||pos.token!==token)throw new Error("MO_SAVEPOINT_ORDER");
    return pos;
  }
  rollback(token){
    const pos=this.#top(token);this.#rewind(pos);this.#marks.pop();this.#discardIfUnmarked();
  }
  release(token){
    this.#top(token);this.#marks.pop();this.#discardIfUnmarked();
  }
  applyBatch(actions){
    this.#open();
    if(!Array.isArray(actions)){
      this.#counts.refused++;return {admission:"OUT_OF_SCOPE",outcome:null,attempted:0,committed:0,refusedAt:null,rejectedAt:null,steps:[]};
    }
    for(let i=0;i<actions.length;i++)if(!admittedTransactionAction(actions[i])){
      this.#counts.refused++;return {admission:"OUT_OF_SCOPE",outcome:null,attempted:0,committed:0,refusedAt:i,rejectedAt:null,steps:[]};
    }
    const token=this.savepoint(),steps=[];
    try{
      for(let i=0;i<actions.length;i++){
        const step=this.apply(actions[i]);steps.push(step);
        if(step.outcome.status==="REJECT"){
          this.rollback(token);
          return {admission:"ADMITTED",outcome:{status:"REJECT",diagnostic:step.outcome.diagnostic},attempted:i+1,committed:0,rejectedAt:i,refusedAt:null,steps:[]};
        }
      }
      this.release(token);
      return {admission:"ADMITTED",outcome:{status:"OK",diagnostic:null},attempted:actions.length,committed:actions.length,rejectedAt:null,refusedAt:null,steps};
    }catch(error){this.rollback(token);throw error;}
  }
  #query(index,key){
    const ids=[...(index.get(key)??[])];
    ids.sort((a,b)=>this.#compareRank("P",a,b));
    this.#counts.relationRecordsRead+=ids.length;
    return ids.map(id=>[id,cloneJSON(this.#state.relations.get(id))]);
  }
  #point(sort,id){
    this.#open();requireId(id);this.#counts.pointReads++;
    const value=this.#map(sort).get(id);
    return value===undefined?undefined:cloneJSON(value);
  }
  readNode(id){return this.#point("N",id);}
  readRelation(id){return this.#point("P",id);}
  hasUsed(endpoint){
    this.#open();const ep=normalizeEndpoint(endpoint);this.#counts.usedReads++;
    return this.#state.used[ep.sort].has(ep.id);
  }
  readRoots(){this.#open();this.#counts.rootReads++;return cloneJSON(this.#state.roots);}
  atCoordinate(owner,label){
    this.#open();const key=this.#coordinateKey(normalizeEndpoint(owner),normalizeLabel(label));
    this.#counts.coordinateReads++;return this.#query(this.#coordinates,key);
  }
  outgoing(endpoint){
    this.#open();this.#counts.incidenceReads++;
    return this.#query(this.#owners,endpointKey(normalizeEndpoint(endpoint)));
  }
  incoming(endpoint){
    this.#open();this.#counts.incidenceReads++;
    return this.#query(this.#targets,endpointKey(normalizeEndpoint(endpoint)));
  }
  static is(value){return value!==null&&typeof value==="object"&&#state in value;}
  snapshot(){
    this.#open();
    const ordered=sort=>new Map([...this.#map(sort)].sort(([a],[b])=>this.#order[sort].get(a)-this.#order[sort].get(b)));
    const copy=cloneMOState({...this.#state,nodes:ordered("N"),relations:ordered("P")});
    validateMOState(copy);this.#counts.snapshots++;this.#counts.fullValidations++;
    return copy;
  }
  accounting(){
    this.#open();
    let retainedRecordPreimages=0,retainedUsedPreimages=0,retainedRootPreimages=0;
    for(const m of this.#marks)if(m.baseline){
      retainedRecordPreimages+=m.baseline.records.N.size+m.baseline.records.P.size;
      retainedUsedPreimages+=m.baseline.added.N.size+m.baseline.added.P.size;
      if(m.baseline.roots!==undefined)retainedRootPreimages++;
    }
    return {...this.#counts,journalRecords:this.#journal.length,openSavepoints:this.#marks.length,
      retainedRecordPreimages,retainedUsedPreimages,retainedRootPreimages,
      N:this.#state.nodes.size,P:this.#state.relations.size,ownerBuckets:this.#owners.size,targetBuckets:this.#targets.size,coordinateBuckets:this.#coordinates.size,
      jsonAdmission:{...this.#jsonCounts,certificates:this.#jsonCertificates?.size??0}};
  }
  finish(){
    this.#open();if(this.#marks.length)throw new Error("MO_SAVEPOINT_ORDER");
    const result=this.snapshot();this.#closed=true;this.#state=null;this.#draft=null;
    this.#owners.clear();this.#targets.clear();this.#coordinates.clear();this.#order=null;this.#jsonCertificates?.clear();
    return result;
  }
}
export function beginMOTransaction(state) {
  return new ReversibleMOTransaction(state);
}
export function isMOTransaction(value){return ReversibleMOTransaction.is(value);}

function endpointJSON(endpoint) {
  return [endpoint.sort, endpoint.id];
}

function endpointFromJSON(value) {
  if (!Array.isArray(value) || value.length !== 2) reject("INVALID_SERIALIZATION");
  return value[0] === "N" ? N(value[1]) : value[0] === "P" ? P(value[1]) : reject("INVALID_SERIALIZATION");
}

export function losslessMOObject(state) {
  validateMOState(state);
  return {
    $mo: "np-state/1",
    nodes: [...state.nodes].sort(([a], [b]) => a.localeCompare(b)).map(([id, node]) => ({ id, kind: node.kind, payload: cloneJSON(node.payload) })),
    relations: [...state.relations].sort(([a], [b]) => a.localeCompare(b)).map(([id, relation]) => ({
      id,
      owner: endpointJSON(relation.owner),
      label: { kind: relation.label.kind, value: relation.label.value },
      bound: relation.bound,
      target: relation.bound ? endpointJSON(relation.target) : null
    })),
    roots: state.roots.map(endpointJSON),
    used: { N: [...state.used.N].sort(), P: [...state.used.P].sort() }
  };
}

export function serializeLosslessMO(state) {
  return JSON.stringify(losslessMOObject(state));
}

export function deserializeLosslessMO(value) {
  const obj = typeof value === "string" ? JSON.parse(value) : cloneJSON(value);
  if (!obj || obj.$mo !== "np-state/1" || !Array.isArray(obj.nodes) || !Array.isArray(obj.relations) || !Array.isArray(obj.roots) || !obj.used) reject("INVALID_SERIALIZATION");
  const state = createMOState();
  if (!Array.isArray(obj.used.N) || !Array.isArray(obj.used.P)) reject("INVALID_SERIALIZATION");
  for (const id of obj.used.N) {
    const normalizedId = requireId(id);
    if (state.used.N.has(normalizedId)) reject("INVALID_SERIALIZATION");
    state.used.N.add(normalizedId);
  }
  for (const id of obj.used.P) {
    const normalizedId = requireId(id);
    if (state.used.P.has(normalizedId)) reject("INVALID_SERIALIZATION");
    state.used.P.add(normalizedId);
  }
  for (const node of obj.nodes) {
    const id = requireId(node.id);
    if (state.nodes.has(id)) reject("INVALID_SERIALIZATION");
    state.nodes.set(id, normalizeNode(node.kind, node.payload));
  }
  for (const relation of obj.relations) {
    const id = requireId(relation.id);
    if (state.relations.has(id)) reject("INVALID_SERIALIZATION");
    if (typeof relation.bound !== "boolean") reject("INVALID_SERIALIZATION");
    if (!relation.bound && relation.target !== null) reject("INVALID_SERIALIZATION");
    state.relations.set(id, {
      owner: endpointFromJSON(relation.owner),
      label: normalizeLabel(relation.label),
      bound: relation.bound,
      target: relation.bound ? endpointFromJSON(relation.target) : null
    });
  }
  state.roots = obj.roots.map(endpointFromJSON);
  validateMOState(state);
  return state;
}
