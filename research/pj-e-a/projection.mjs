// PJ-E-A: finite read-only context projection; no store/authority implementation.
import {createMOState,executeMOCreationBatch,N,P,Role,losslessMOObject,deserializeLosslessMO} from "../../src/mo-reference.js";

const ownerOf=id=>id.split("#")[0];
const endpoint=id=>id.includes("#")?P(id):N(id);

// Shared selection policy. The provider alone owns permission and source lookup.
// The admitted fixture has only note references and one-level P references.
export function select(provider,{indexGeneration,roots,depth,cap}){
 const generation=provider.generation,notes=new Map(),observed=new Map(),links=new Map();
 if(indexGeneration!==generation)return {generation,status:"STALE",notes,links};
 const queue=roots.map(id=>[id,0]),seen=new Set();
 let unavailable=false,limited=false;
 for(let pos=0;pos<queue.length;pos++){
  const [id,d]=queue[pos];
  if(seen.has(id))continue;
  seen.add(id);
  if(notes.size>=cap){limited=true;continue;}
  const record=provider.read(id);
  if(record===null){unavailable=true;continue;}
  notes.set(id,{source:record.source,text:record.text});
  if(d<depth)for(const [i,target] of record.refs.entries()){
   observed.set(id+"#"+i,target);
   queue.push([ownerOf(target),d+1]);
  }
 }
 // Note-target links first, then relation-target links. No dangling endpoints
 // and no disclosure of skipped identifiers in the returned wire.
 for(const [id,target] of observed)if(!target.includes("#")&&notes.has(target))links.set(id,target);
 for(const [id,target] of observed)if(target.includes("#")){
  if(links.has(target)&&!observed.get(target).includes("#"))links.set(id,target);
  else limited=true;
 }
 return {generation,status:unavailable?"UNAVAILABLE":limited?"LIMITED":"OK",notes,links};
}
export function hypermedia({generation,status,notes,links}){
 return {generation,status,notes:Object.fromEntries(notes),links:Object.fromEntries(links)};
}
export function mo({generation,status,notes,links}){
 const actions=[];
 for(const [id,payload] of notes)actions.push({op:"createNode",id,kind:"entity",payload});
 for(const [id,target] of links)actions.push({op:"createRelation",id,owner:N(ownerOf(id)),label:Role("ctx:ref"),target:endpoint(target)});
 actions.push({op:"setRoots",roots:[...notes.keys()].map(N)});
 const result=executeMOCreationBatch(createMOState(),actions);
 if(result.admission!=="ADMITTED"||result.outcome.status!=="OK")throw Error("MO_PROJECTION_REJECTED");
 return {generation,status,graph:losslessMOObject(result.state)};
}
export function observeMO({generation,status,graph}){
 const state=deserializeLosslessMO(graph);
 const notes=Object.fromEntries([...state.nodes].map(([id,node])=>{
  if(node.kind!=="entity")throw Error("OUT_OF_SCOPE_NODE");
  return [id,node.payload];
 }));
 const links=Object.fromEntries([...state.relations].map(([id,rel])=>{
  if(rel.owner.sort!=="N"||rel.owner.id!==ownerOf(id)||rel.label.kind!=="role"||rel.label.value!=="ctx:ref"||!rel.bound||
     rel.target.sort!==endpoint(rel.target.id).sort)throw Error("OUT_OF_SCOPE_RELATION");
  return [id,rel.target.id];
 }));
 return {generation,status,notes,links};
}
