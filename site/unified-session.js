import { snapshotPC2A1Session, createPC3S3Session, reconcilePC3NumericState, validateSessionPublication } from "../research/pc2/a1-contextual-json.mjs";
import { executeC2Timed } from "../research/pc3-s5c1/deadline.mjs";
import { cloneStrictJSON, parseJSONSource, sourceRanges, requireDocumentId } from "../src/strict-json.js";
import { N,P,Role,createMOState,executeMOAtomically,sameEndpoint } from "../src/mo-core.js";
import { objectivateNaturalJSON,serializeE1State,deserializeE1State,createE1State,validateE1State,NATURAL_JSON_ROOT_SLOT } from "../research/pc1/e1-witness.mjs";
import {locateVPath,projectionOccurrences} from "./mo-projection-sync.js";
import {createWorkingSession} from "../src/working-session.js";
import {portError} from "../src/document-port-error.js";

// Authored C2 examples, never lowered from an old dialect at runtime.
export const examples={
 ordinary:'{"a":1,"$rel":1}',
 where:JSON.stringify({$obj:[null,2,false,"4",{}],$rel:"where",$sub:{$objref:"$obj",$rel:"is_string"}},null,2)
};
for(let mask=0;mask<8;mask++){
 const v={a:1};
 if(mask&4)v.$obj="O";
 if(mask&2)v.$rel=7;
 if(mask&1)v.$sub="S";
 examples["ORS "+mask.toString(2).padStart(3,"0")]=JSON.stringify(v,null,2);
}
examples.reflective=examples.where;
const ref=address=>({$ref:address});
const filterSource={filter:{$obj:[null,2,false,"4",{}],$rel:"where",$sub:{$objref:"$obj",$rel:"is_string"}},patch:{$obj:"is_null",$rel:"=",$subref:"$ent/filter/$sub/$rel"},$rel:["$ent/filter","$ent/patch","$ent/filter"]};
const c2Examples={
 "C2 filter / patch / filter":filterSource,
 "C2 explicit references":{...filterSource,$rel:filterSource.$rel.map(ref)},
 "C2 PrepareFullReport fragment":{$rel:[{$objref:"#/eq_entity_name",$rel:"="},{$obj:null,$rel:"="},{$obj:["$$obj/FileName","$$obj/param11/meas_count"],$rel:"foreachobj",$sub:[{"$rel/func":{"$rel/$obj":{$objref:"$obj",$rel:"="},"$rel/$rel":{$objref:"#/eq_entity_name",$rel:"="}}},"$rel/func"]}]},
 "C2 VIEW":{model:{$obj:42,$rel:"="},$rel:{$objref:"$ent/model",$rel:"VIEW",$subref:"$rel/out"}},
 "C2 rollback":{$obj:[{x:1},{x:2}],$rel:"foreachobj",$sub:{$obj:9,$rel:"=",$subref:"$obj/x"}},
 "C2 roles":{A:7,k:"=",$objref:"$ent/A",$relref:"$ent/k",$subref:"$rel/out"},
 "C2 caller":{body:11,$rel:[{body:22,$relref:"$ent/body"}]},
 "C2 child":{body:11,$rel:[{body:22,$rel:"$ent/body"}]},
 "C2 literal":{A:7,$obj:ref("$ent/A"),$rel:"="},
 "C2 conflict":{$obj:null,$objref:null,$rel:null,$relref:null,$sub:null,$subref:null}
};
for(const controller of ["=","ALIAS"])c2Examples["C2 "+(controller==="="?"COPY":"ALIAS")]={a:{x:1},b:{x:2},$rel:[{$objref:"$ent/a",$rel:controller,$subref:"$ent/b"},{$obj:9,$rel:"=",$subref:"$ent/a/x"},{"$rel/result":{$objref:"$ent/b",$rel:"="}}]};
for(const [name,value] of Object.entries(c2Examples))examples[name]=JSON.stringify(value,null,2);
export function exampleExecution(name){return {registry:name==="C2 PrepareFullReport fragment"?{"#":{eq_entity_name:"="}}:{}}}
function executionMetrics(program,text,run,ms){
 const state=run.session.state;
 return {sourceBytes:text===null?null:new TextEncoder().encode(JSON.stringify(JSON.parse(text))).length,
 before:{N:program.state.mo.nodes.size,P:program.state.mo.relations.size,frames:program.state.frames.size},
 after:{N:state.mo.nodes.size,P:state.mo.relations.size,frames:state.frames.size},
 committedEvents:run.committedTrace.length,attemptedEvents:run.attemptedTrace.length,
 recordedMOActions:run.committedTrace.reduce((n,e)=>n+(e.actions?.length??(e.action?1:0)),0),elapsedMs:ms};
}
examples.ent_abc=null;
examples["sharing + cycles"]=null;
const role=Role("pc1:e1:duplet");
export function mathematicalExample(name){
 const a=[{op:"createNode",id:"a",kind:"string",payload:"a"},{op:"createNode",id:"b",kind:"string",payload:"b"},{op:"createNode",id:"c",kind:"string",payload:"c"},
 {op:"createRelation",id:"s1",owner:N("a"),label:role,target:N("b")},
 {op:"createRelation",id:"r2",owner:P("s1"),label:role,target:N("c")}];
 if(name==="sharing + cycles"){
  a.push({op:"createRelation",id:"s2",owner:N("a"),label:role,target:N("b")},
  {op:"createRelation",id:"shared",owner:P("s1"),label:role,target:P("s1")},
  {op:"createRelation",id:"self",owner:N("a"),label:role,target:P("s1")},
  {op:"rebindRelation",id:"self",target:P("self")},
  {op:"createRelation",id:"mutual",owner:P("self"),label:role,target:P("shared")},
  {op:"moveRelation",id:"shared",owner:P("mutual")});
 }
 a.push({op:"setRoots",roots:[P("r2")]});
 const t=executeMOAtomically(createMOState(),a);
 if(t.outcome.status!=="OK")throw Error(t.outcome.diagnostic);
 return {state:createE1State(t.state)};
}
export { sourceRanges };
export function sourceIdentityAt(program,text,offset){
 const ranges=sourceRanges(text).filter(x=>x.start<=offset&&offset<x.end).sort((a,b)=>b.path.length-a.path.length);
 if(!ranges.length)return null;
 const x=ranges[0],v=locateVPath(program.state.mo,undefined,x.path);
 if(!v.ok)return null;
 return offset<x.valueStart&&v.relation?v.relation:v.node;
}
export function sourceOccurrenceInfo(program,text,identity){
 if(text===null)return {ranges:[],truncated:false,diagnostic:"SOURCE_UNAVAILABLE"};
 const v=projectionOccurrences(program.state.mo,undefined,identity);
 if(!v.ok)return {ranges:[],truncated:false,diagnostic:v.diagnostic};
 const paths=new Set(v.paths.map(x=>JSON.stringify(x)));
 try{return {ranges:sourceRanges(text).filter(x=>paths.has(JSON.stringify(x.path))),truncated:v.truncated,diagnostic:null}}
 catch(e){return {ranges:[],truncated:true,diagnostic:e.message}}
}
export function rangesForIdentity(program,text,identity){return sourceOccurrenceInfo(program,text,identity).ranges}
export function occurrenceIdentity(program,root,path,selected){
 const v=locateVPath(program.state.mo,root,path),e=selected.sort==="P"?v.relation:v.node;
 return v.ok&&e?.sort===selected.sort&&e.id===selected.id?e:null;
}
export function incomingAttachments(program,identity){
 const out=[];
 for(const [id,r] of program.state.mo.relations)for(const [side,e] of [["B",r.owner],["E",r.target]])if(e?.sort===identity.sort&&e.id===identity.id)out.push({identity:P(id),side});
 return out;
}
export function createImportCoordinator(){
 let generation=0;
 return {cancel(){generation++},async request(read,commit,onError){
  const token=++generation;
  try{const value=await read();if(token!==generation)return "STALE";commit(value);return "COMMITTED"}
  catch(e){if(token!==generation)return "STALE";onError(e);return "REJECT"}
 }};
}
function parseSource(text,registry){if(typeof text!=="string")throw Error("No Natural JSON source");return createPC3S3Session(text,{registry,rawSource:true,sourceMaxNodes:100000})}
// Reader only: materialize an independent value; never acquire a writer.
export async function readDocumentDraft(reader,snapshot,documentId){
 const working=await createWorkingSession(reader,snapshot,[documentId]);
 return JSON.stringify(working.exportDocument(documentId),null,2);
}
export async function readLocalJSON(text){
 // A local file is already a detached raw string. Do not stringify it:
 // numeric lexical classes would be lost before the explicit Apply.
 cloneStrictJSON(parseJSONSource(text).value);
 return text;
}
// Pure display projection: relation identities are never merged or recursively expanded.
const displayKey=e=>e.sort+":"+e.id;
export function networkPresentation(program,{applied=null,roles={},sourceController=null,resultEndpoint=null,selected=null,all=false}={}){
 const mo=program.state.mo,records=[...Array.from(mo.nodes,([id,r])=>({sort:"N",id,r})),...Array.from(mo.relations,([id,r])=>({sort:"P",id,r}))];
 const index=new Map(records.map(e=>[displayKey(e),e]));
 const root=mo.roots[0],treeLayout=root?.sort==="N"&&mo.relations.has(NATURAL_JSON_ROOT_SLOT);
 const keep=new Set(),expanded=new Set();
 const structural=new Map();
 for(const e of records)if(e.sort==="P"&&["key","index"].includes(e.r.label.kind)&&e.r.owner.sort==="N"){
   const id=e.r.owner.id;if(!structural.has(id))structural.set(id,[]);structural.get(id).push(e)
 }
 for(const list of structural.values())list.sort((a,b)=>typeof a.r.label.value==="number"&&typeof b.r.label.value==="number"?a.r.label.value-b.r.label.value:String(a.r.label.value).localeCompare(String(b.r.label.value)));
 function add(e,subtree=false){
  if(!e)return;const k=displayKey(e),r=index.get(k);if(!r)return;
  const first=!keep.has(k);keep.add(k);
  if(r.sort==="P"){
   if(first)add(r.r.owner);
   if(first||subtree&&!expanded.has(k)){if(subtree)expanded.add(k);add(r.r.target,subtree)}
  }else if(subtree&&!expanded.has(k)){
   expanded.add(k);for(const p of structural.get(r.id)??[])add(p,true)
  }
 }
 if(all||!treeLayout||program===applied){for(const e of records)keep.add(displayKey(e))}
 else{
  add(root,true);add(P(NATURAL_JSON_ROOT_SLOT));
  if(applied){for(const [id] of applied.state.mo.nodes)add(N(id));for(const [id] of applied.state.mo.relations)add(P(id))}
  for(const id of Object.values(roles))add(P(id),true);
  if(sourceController)add(P(sourceController));
  add(resultEndpoint,true);add(selected);
 }
 const shown=records.filter(e=>keep.has(displayKey(e))),positions=new Map();
 let leaf=0,maxX=0;
 if(treeLayout){
  const active=new Set();
  function put(e,x,y){positions.set(displayKey(e),{x,y});maxX=Math.max(maxX,x)}
  function visit(e,depth){
   const k=displayKey(e);if(!keep.has(k)||!index.has(k))return null;
   if(positions.has(k))return positions.get(k).y;
   if(active.has(k))return null;active.add(k);
   const x=76+depth*136,children=e.sort==="N"?structural.get(e.id)??[]:[];
   const ys=[];
   for(const p of children){const pk=displayKey(p);if(!keep.has(pk)||positions.has(pk))continue;
    const targetKey=p.r.target?displayKey(p.r.target):null;
    const y0=p.r.target?.sort==="N"&&!positions.has(targetKey)&&!active.has(targetKey)?visit(p.r.target,depth+2):null;
    const y=y0??(49+leaf++*74);
    put(p,76+(depth+1)*136,y);ys.push(y)
   }
   const y=ys.length?(ys[0]+ys.at(-1))/2:49+leaf++*74;
   put(e,x,y);active.delete(k);return y;
  }
  visit(root,0);
 }
 const rest=shown.filter(e=>!positions.has(displayKey(e))),baseY=treeLayout?Math.max(120,49+leaf*74):45;
 const cols=treeLayout?Math.max(4,Math.floor((maxX+100)/160)):4;
 rest.forEach((e,i)=>positions.set(displayKey(e),{x:treeLayout?76+i%cols*160:95+i%cols*180,y:baseY+Math.floor(i/cols)*76}));
 return {records:shown,positions,total:records.length,treeLayout};
}
// Trusted host boundary: one snapshot, explicit whole-document read grants,
// and a separate session-level EXEC decision for the selected working model.
// EXEC may interpret any selected data as C2 code, including self-modified
// values; it is not a per-document provenance policy. DATA never runs.
// No provider/handle is retained.
export async function openDocumentSession(reader,snapshot,{source,bindings={},readableDocumentIds,entry="DATA"}={}){
 if(!["DATA","EXEC"].includes(entry)||!Array.isArray(readableDocumentIds))throw portError("INVALID_REFERENCE","Invalid session admission");
 const selection=cloneStrictJSON({source,bindings,readableDocumentIds});
 if(!selection.bindings||typeof selection.bindings!=="object"||Array.isArray(selection.bindings))throw portError("INVALID_REFERENCE","Invalid logical bindings");
 const allowed=new Set(selection.readableDocumentIds.map(requireDocumentId));
 const ids=[requireDocumentId(selection.source)],names=Object.entries(selection.bindings);
 for(const [name,id] of names){
  requireDocumentId(name);requireDocumentId(id);
  if(name.startsWith("$")||name.includes("/"))throw portError("INVALID_REFERENCE","Invalid logical name");
  ids.push(id);
 }
 if(ids.length>10000)throw portError("RESOURCE_LIMIT","Too many working documents");
 if(new Set(ids).size!==ids.length)throw portError("INVALID_REFERENCE","Duplicate document selection");
 if(ids.some(id=>!allowed.has(id)))throw portError("ACCESS_DENIED","Document read not granted");
 let working;
 try{working=await createWorkingSession(reader,snapshot,ids,{maxTotalNodes:100000,maxTotalTextUnits:8*1024*1024})}
 catch(e){
  const code=["NOT_FOUND","INVALID_REFERENCE","SNAPSHOT_UNAVAILABLE","INTEGRITY_FAILURE","ACCESS_DENIED","RESOURCE_LIMIT","UNSUPPORTED","INTERNAL"].includes(e?.code)?e.code:"INTERNAL";
  throw portError(code,"Document session materialization failed");
 }
 // The temporary, cumulatively bounded JSON session is not retained as
 // mutable authority beside the N/P state.
 const value=working.exportDocument(selection.source);
 const registry=Object.fromEntries(names.map(([name,id])=>[name,working.exportDocument(id)]));
 const model=createPC3S3Session(value,{registry});
 return createUnifiedSession(JSON.stringify(value,null,2),{model,registry,allowExecution:entry==="EXEC"});
}
export function createUnifiedSession(text=examples.where,{model=null,registry={},allowExecution=true}={}){
 const initialRegistry=cloneStrictJSON(registry);
 let applied=model??parseSource(text,initialRegistry),appliedText=model&&!model.numericTags?null:text,draft=appliedText;
 let branch=null,attempt=null,diagnostic=null,projectionDiagnostic=model&&!model.numericTags?"MATHEMATICAL_EXAMPLE":null;
 let edits=[],runs=[],history=[],lastReject=null,projectionPartial=!!model;
 const layout=new Map();
 function reset(){
  // Worker owns a private attempt; Reset invalidates publication. Do not
  // start another worker until this one settles or reaches its watchdog.
  if(attempt)attempt.cancelled=true;
  branch=null;diagnostic=null;lastReject=null;
 }
 function guard(){if(attempt||draft!==appliedText)throw Error("Stop or apply first")}
 function rejectAttempt(kind,detail){diagnostic=detail;lastReject={kind,diagnostic:detail}}
 function fresh(sort){let i=1;while(applied.state.mo.used[sort].has("studio:"+sort+":"+i))i++;return "studio:"+sort+":"+i}
 function publish(program,replacement=false,receipt=null){
  const next=replacement?program:applied.numericTags?reconcilePC3NumericState(applied,program.state):program;
  if(receipt||next.numericTags)validateSessionPublication(next,replacement?null:applied,receipt);
  else validateE1State(next.state);
  let projection=null,error=null;
  try{projection=JSON.stringify(objectivateNaturalJSON(next),null,2)}catch(e){error=e.diagnostic??e.message}
  reset();applied=next;draft=appliedText=projection;projectionDiagnostic=error;projectionPartial=true;
 }
 function semanticActions(actions){
  guard();if(!Array.isArray(actions)||!actions.length)throw Error("Nonempty action array required");
  if(actions.some(a=>a.id===NATURAL_JSON_ROOT_SLOT||a.op==="setRoots"))throw Error("Source root anchor and root set are reserved");
  const t=executeMOAtomically(applied.state.mo,actions);
  if(t.outcome.status!=="OK"){rejectAttempt("edit",t.outcome.diagnostic);return t}
  const state={...applied.state,mo:t.state};
  try{publish({state})}catch(e){rejectAttempt("edit",e.diagnostic??e.message);return {state:applied.state.mo,outcome:{status:"REJECT",diagnostic,semanticChange:false},trace:[]}}
  const edit={kind:"edit",actions,outcome:t.outcome,trace:t.trace};edits.push(edit);history.push(edit);return t;
 }
 async function run({maxTimeMs=10000}={}){
  guard();
  if(allowExecution!==true){reset();rejectAttempt("run","ACCESS_DENIED");return null}if(!applied.numericTags||!applied.state.mo.relations.has(NATURAL_JSON_ROOT_SLOT))throw Error("Natural JSON execution unavailable for this model");
  reset();
  const input=applied,sourceText=appliedText,token={cancelled:false};
  attempt=token;
  try{
   const start=performance.now(),out=await executeC2Timed(input,{maxTimeMs}),ms=performance.now()-start;
   if(token.cancelled)return null;
   if(out.diagnostic!==null){rejectAttempt("run",out.diagnostic);lastReject={...lastReject,attemptedTrace:out.attemptedTrace};return null}
   const program=out.session;
   const resultEndpoint=program.state.mo.relations.get(out.resultSlot.id).target;
   branch={mode:"C2 EXEC",program,result:out.result,resultEndpoint,resultSlot:out.resultSlot,hostFrame:out.hostFrame,trace:out.committedTrace,sourceProgram:input,sourceText,metrics:executionMetrics(input,sourceText,out,ms)};
   runs.push(branch);history.push({kind:"run",run:branch});return branch;
  }finally{attempt=null}
 }
 function adopt(){
  guard();if(branch?.mode!=="C2 EXEC")throw Error("No committed C2 branch");
  try{publish(branch.program,true,branch);return applied}
  catch(e){branch=null;rejectAttempt("adopt",e.diagnostic??e.message);throw e}
 }
 function data(){
  guard();const result=objectivateNaturalJSON(applied);
  reset();branch={mode:"DATA",program:applied,result,resultEndpoint:applied.state.mo.roots[0],trace:[],sourceProgram:applied,sourceText:appliedText};return branch;
 }
 return {
  layout,get draft(){return draft},get appliedText(){return appliedText},get dirty(){return draft!==appliedText},get projectionPartial(){return projectionPartial},
  get applied(){return applied},get branch(){return branch},get running(){return attempt!==null},
  get diagnostic(){return diagnostic},get projectionDiagnostic(){return projectionDiagnostic},
  get edits(){return edits.slice()},get runs(){return runs.slice()},get history(){return history.slice()},get lastReject(){return lastReject},
  get executable(){return allowExecution===true&&!!applied.numericTags&&applied.state.mo.relations.has(NATURAL_JSON_ROOT_SLOT)},
  get sessionSnapshot(){return applied.numericTags?snapshotPC2A1Session(applied):null},
  get visible(){return branch?.program??applied},
  run,adopt,data,reset,
  edit(text){if(attempt)throw Error("Stop execution before editing");draft=text},
  apply(){if(attempt)throw Error("Stop execution before Apply");try{const next=parseSource(draft,initialRegistry);reset();applied=next;appliedText=draft;projectionDiagnostic=null;projectionPartial=false;layout.clear();edits=[];runs=[];history=[];return true}catch(e){diagnostic=e.message;return false}},
  discard(){if(attempt)throw Error("Stop execution before discarding draft");draft=appliedText;diagnostic=null},
  reflect(path,role,value){
   guard();if(role!=="R"||typeof value!=="string")throw Error("Reflect requires a local string controller");
   const v=locateVPath(applied.state.mo,undefined,[...path,"$rel"]);
   if(!v.ok||!v.relation||applied.state.mo.nodes.get(v.node.id)?.kind!=="string")throw Error("ROLE_NOT_EXPLICIT");
   const id=fresh("N"),t=semanticActions([{op:"createNode",id,kind:"string",payload:value},{op:"rebindRelation",id:v.relation.id,target:N(id)}]);
   if(t.outcome.status!=="OK")throw Error(t.outcome.diagnostic);
   return {program:applied,sourceSlot:v.relation,trace:t.trace};
  },
  endpoint(id,side,target){
   if(side!=="B"&&side!=="E")throw Error("Invalid endpoint side");
   return semanticActions([side==="B"?{op:"moveRelation",id,owner:target}:{op:"rebindRelation",id,target}]);
  },
  createAtom(value){guard();const id=fresh("N"),kind=value===null?"null":typeof value;
   if(!["null","boolean","number","string"].includes(kind))throw Error("Atom must be scalar JSON");
   const t=semanticActions([{op:"createNode",id,kind,payload:value}]);return {transition:t,identity:N(id)}},
  createRelation(begin,end){guard();const id=fresh("P");
   const t=semanticActions([{op:"createRelation",id,owner:begin,label:role,target:end}]);return {transition:t,identity:P(id)}},
  remove(identity){return semanticActions([{op:identity.sort==="N"?"deleteNode":"deleteRelation",id:identity.id}])},
  atomic(actions){return semanticActions(actions)},
  stageDocument(text){guard();draft=text;return true},
  exportSource(){if(appliedText===null)throw Error("Natural JSON projection unavailable");return appliedText},
  // E1 is a model-only exchange, not a full W snapshot. A newly imported
  // model starts a new session and infers default M from canonical payloads.
  importExact(text){guard();try{const state=deserializeE1State(text),next=state.mo.relations.has(NATURAL_JSON_ROOT_SLOT)?createPC3S3Session(null,{registry:initialRegistry,modelState:state}):{state};publish(next,true);layout.clear();edits=[];runs=[];history=[];return true}catch(e){diagnostic=e.message;return false}},
  lossless(){return serializeE1State(applied.state)}
 };
}
