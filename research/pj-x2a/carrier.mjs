// Standalone experimental carrier: owner-local typed buckets, not global P table.
// Both profiles share aggregate mechanics; hybrid adds explicit nonstructural overlay.
// No R0 imports; G is a reporting projection, not an executable intermediate state.
const copy=structuredClone;
const ep=(sort,id)=>({sort,id}), N=id=>ep("N",id), P=id=>ep("P",id);
const label=(kind,value)=>({kind,value}), I=i=>label("index",i), K=k=>label("key",k);
const key=l=>JSON.stringify([l.kind,l.value]), unkey=k=>{const [kind,value]=JSON.parse(k);return label(kind,value)};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sorted=xs=>[...xs].sort();
const byId=(a,b)=>a.id.localeCompare(b.id);
const fail=diagnostic=>{throw Object.assign(new Error(diagnostic),{diagnostic})};
const endpoint=e=>e&&[e.sort,e.id], from=e=>e&&ep(...e);
const structural=l=>l.kind==="index"||l.kind==="key";
const kind=v=>v===null?"null":Array.isArray(v)?"array":typeof v;
const valueOf=(k,v)=>k==="array"||k==="object"?null:v??null;
const sameValue=(a,b)=>{if(a===b)return true;if(a===null||b===null||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;const ak=Object.keys(a).sort(),bk=Object.keys(b).sort();return equal(ak,bk)&&ak.every(k=>sameValue(a[k],b[k]))};
// Shared empty read view; mutations always use the owner's private map.
const emptyMembers=new Map(), membersOf=c=>c.members??emptyMembers;
class Store {
 constructor(hybrid,lazy=false){this.hybrid=hybrid;this.lazy=lazy;this.cells=new Map();this.extra=new Map();this.roots=[];this.used={N:new Set(),P:new Set()};}
 clone(){const n=new Store(this.hybrid,this.lazy);Object.assign(n,copy({cells:this.cells,extra:this.extra,roots:this.roots,used:this.used}));return n}
 node(id,k,v){this.cells.set(id,{kind:k,value:valueOf(k,v),members:this.lazy?null:new Map()});this.used.N.add(id)}
 // Structural label and owner are stored once by bucket location, not duplicated per incidence.
 put(id,owner,l,target){const slot={id,target:copy(target)};
  if(owner.sort==="N"&&structural(l)){
   const cell=this.cells.get(owner.id),buckets=cell.members??(cell.members=new Map()),k=key(l);
   if(!buckets.has(k))buckets.set(k,[]);
   buckets.get(k).push(slot);
  }else{if(!this.hybrid)fail("OUT_OF_SCOPE_OP");this.extra.set(id,{...slot,owner:copy(owner),label:copy(l)})}
  this.used.P.add(id);
 }
 *members(id){for(const [k,slots] of membersOf(this.cells.get(id)))for(const slot of slots)yield {id:slot.id,owner:N(id),label:unkey(k),target:slot.target}}
 *entries(){for(const id of this.cells.keys())yield* this.members(id);yield* this.extra.values()}
 find(id){for(const e of this.entries())if(e.id===id)return e;return null}
 remove(id){if(this.extra.delete(id))return;for(const cell of this.cells.values())for(const [k,slots] of membersOf(cell)){const i=slots.findIndex(s=>s.id===id);if(i>=0){slots.splice(i,1);if(!slots.length)cell.members.delete(k);if(this.lazy&&!cell.members.size)cell.members=null;return}}}
 exists(e){return e.sort==="N"?this.cells.has(e.id):!!this.find(e.id)}
 refs(e,except){return [...this.entries()].some(p=>p.id!==except&&(equal(p.owner,e)||equal(p.target,e)))}
 live(){return {N:sorted(this.cells.keys()),P:sorted([...this.entries()].map(p=>p.id))}}
 validate(){for(const p of this.entries()){if(!this.exists(p.owner))fail("DANGLING_OWNER");if(p.target&&!this.exists(p.target))fail("DANGLING_TARGET")}for(const e of this.roots)if(!this.exists(e))fail("DANGLING_ROOT")}
 // Internal fingerprint: compare owner-local aggregate structure, not G.
 fingerprint(){return JSON.stringify([sorted(this.cells.keys()).map(id=>{const c=this.cells.get(id);return [id,c.kind,c.value,sorted(membersOf(c).keys()).map(k=>[k,[...membersOf(c).get(k)].sort(byId)])]}),[...this.extra.values()].sort(byId),this.roots,sorted(this.used.N),sorted(this.used.P)])}
 G(){return {$mo:"np-state/1",nodes:[...this.cells].map(([id,c])=>({id,kind:c.kind,payload:copy(c.value)})).sort(byId),relations:[...this.entries()].map(p=>({id:p.id,owner:endpoint(p.owner),label:p.label,bound:p.target!==null,target:endpoint(p.target)})).sort(byId),roots:this.roots.map(endpoint),used:{N:sorted(this.used.N),P:sorted(this.used.P)}}}
 project(root){if(!root)fail("JSON_ROOT_REQUIRED");if(root.sort!=="N")fail("JSON_ROOT_NOT_NODE");
  const active=new Set();
  const visit=id=>{if(active.has(id))fail("JSON_CYCLE");const c=this.cells.get(id);if(!c)fail("JSON_UNSUPPORTED_NODE");
   const container=c.kind==="array"||c.kind==="object";
   if(!container){if(membersOf(c).size)fail("JSON_SCALAR_HAS_MEMBERS");return copy(c.value)}
   const isArray=c.kind==="array",expected=isArray?"index":"key",items=[];
   active.add(id);
   try{
    if([...membersOf(c).keys()].some(k=>unkey(k).kind!==expected))fail("JSON_LABEL_KIND");
    for(const [k,slots] of membersOf(c)){
     const l=unkey(k);
     for(const slot of slots){if(!slot.target)fail("JSON_UNBOUND_MEMBER");if(slot.target.sort!=="N")fail("JSON_RELATION_TARGET")}
     if(slots.length!==1)fail(isArray?"JSON_DUPLICATE_INDEX":"JSON_DUPLICATE_KEY");
     items.push([l.value,slots[0].target.id]);
    }
    items.sort((a,b)=>isArray?a[0]-b[0]:a[0].localeCompare(b[0]));
    if(isArray&&items.some(([i],j)=>i!==j))fail("JSON_SPARSE_ARRAY");
    return isArray?items.map(([,id])=>visit(id)):Object.fromEntries(items.map(([k,id])=>[k,visit(id)]));
   }finally{active.delete(id)}
  };return visit(root.id)
 }
 canonical(root){this.project(root);if(this.roots.length!==1||!equal(this.roots[0],root)||this.extra.size)fail("JSON_NOT_CANONICAL_TREE");
  const visited=new Set();const walk=id=>{if(visited.has(id))fail("JSON_NOT_CANONICAL_TREE");visited.add(id);for(const p of this.members(id))walk(p.target.id)};walk(root.id);
  if(visited.size!==this.cells.size)fail("JSON_NOT_CANONICAL_TREE")
 }
 count(){let buckets=0,slots=0,containers=0,scalars=0,maps=0;for(const c of this.cells.values()){if(c.kind==="array"||c.kind==="object")containers++;else scalars++;if(c.members!==null){if(!(c.members instanceof Map)||this.lazy&&!c.members.size)throw Error("MEMBER_MAP_INVARIANT");maps++;}buckets+=membersOf(c).size;for(const s of membersOf(c).values())slots+=s.length}
  // Units: model records (not bytes), including keys, handles, reference slots, and history.
  return {containerCells:containers,scalarCells:scalars,cellIdentityKeys:this.cells.size,memberMaps:maps,bucketKeys:buckets,bucketLists:buckets,incidenceSlots:slots,incidenceIds:slots,incidenceTargetRefs:slots,overlayRecords:this.extra.size,overlayKeys:this.extra.size,overlayOwnerRefs:this.extra.size,overlayLabels:this.extra.size,overlayTargetRefs:this.extra.size,rootRefs:this.roots.length,usedN:this.used.N.size,usedP:this.used.P.size,allocatorCounters:2,allocatorPrefixes:2,profileFlag:1};
 }
}
const delta=(a,b)=>{const x=a.live(),y=b.live(),persistence={},born={},dead={};for(const k of ["N","P"]){persistence[k]=x[k].filter(id=>y[k].includes(id)).map(id=>[id,id]);born[k]=y[k].filter(id=>!x[k].includes(id));dead[k]=x[k].filter(id=>!y[k].includes(id))}return {persistence,born,dead}};
function apply(s,a){
 const id=a.id;
 const lookup=()=>s.find(id)??fail("MISSING_RELATION");
 switch(a.op){
 case "createNode":if(s.used.N.has(id))fail("NO_RESURRECTION");s.node(id,a.kind,a.payload);return N(id);
 case "deleteNode":if(!s.cells.has(id))fail("MISSING_NODE");if(s.roots.some(e=>equal(e,N(id))))fail("ROOT_CONFLICT");if(s.refs(N(id)))fail("NODE_REFERENCED");s.cells.delete(id);return N(id);
 case "createRelation":if(s.used.P.has(id))fail("NO_RESURRECTION");if(!s.exists(a.owner))fail("MISSING_OWNER");if(a.target&&!s.exists(a.target))fail("MISSING_TARGET");s.put(id,a.owner,a.label,a.target??null);return P(id);
 case "deleteRelation":lookup();if(s.roots.some(e=>equal(e,P(id))))fail("ROOT_CONFLICT");if(s.refs(P(id),id))fail("RELATION_REFERENCED");s.remove(id);return P(id);
 case "relabelRelation":{const p=lookup();if(!equal(p.label,a.label)){s.remove(id);s.put(id,p.owner,a.label,p.target)}return P(id)}
 case "rebindRelation":{const p=lookup(),target=a.target??null;if(target&&!s.exists(target))fail("MISSING_TARGET");if(!equal(p.target,target)){s.remove(id);s.put(id,p.owner,p.label,target)}return P(id)}
 case "setNode":{const c=s.cells.get(id);if(!c)fail("MISSING_NODE");c.kind=a.kind;c.value=valueOf(a.kind,a.payload);return N(id)}
 case "setRoots":for(const root of a.roots)if(!s.exists(root))fail("DANGLING_ROOT");if(new Set(a.roots.map(e=>JSON.stringify(e))).size!==a.roots.length)fail("DUPLICATE_ROOT");s.roots=copy(a.roots);return s.roots;
 case "reassert":{const p=lookup();if(s.used.P.has(a.freshId))fail("NO_RESURRECTION");if(s.refs(P(id),id)||s.roots.some(e=>equal(e,P(id))))fail("RELATION_REFERENCED");s.remove(id);s.put(a.freshId,p.owner,p.label,p.target);return P(a.freshId)}
 default:fail("OUT_OF_SCOPE_OP")
 }
}
const result=(a,b,status,diagnostic,ret)=>({outcome:{status,diagnostic,return:ret,semanticChange:a.fingerprint()!==b.fingerprint()},...delta(a,b)});
function one(s,a){const d=s.clone();try{const ret=apply(d,a);d.validate();return [d,result(s,d,"OK",null,ret)]}catch(e){if(!e.diagnostic||e.diagnostic==="OUT_OF_SCOPE_OP")throw e;return [s,result(s,s,"REJECT",e.diagnostic,null)]}}
function atomic(s,actions){let cur=s;const trace=[];for(const action of actions){const [next,t]=one(cur,action);if(t.outcome.status==="REJECT")return [s,{...result(s,s,"REJECT",t.outcome.diagnostic,null),trace:[]}];trace.push({action:copy(action),...t});cur=next}return [cur,{...result(s,cur,"OK",null,null),trace}]}
class Allocator{
 constructor(){this.N=1;this.P=1}
 take(sort,used){let id;do{id=sort+"$"+this[sort]++}while(used.has(id));used.add(id);return id}
}
const action=(op,args)=>({op,...args});
function planValue(v,s,alloc){const used={N:new Set(s.used.N),P:new Set(s.used.P)},actions=[];
 const build=v=>{const id=alloc.take("N",used.N),k=kind(v);actions.push(action("createNode",{id,kind:k,...(k==="array"||k==="object"?{}:{payload:v})}));
  if(k==="array"||k==="object")for(const i of (k==="array"?v.map((_,i)=>i):Object.keys(v).sort())){const child=build(v[i]);actions.push(action("createRelation",{id:alloc.take("P",used.P),owner:N(id),label:k==="array"?I(i):K(i),target:N(child)}))}return id};
 return {id:build(v),actions,used}
}
function pathTo(s,root,path){let id=root.id,parent=null;for(const segment of path){const c=s.cells.get(id),k=typeof segment==="string"?"object":"array";if(c.kind!==k)fail("JSON_PATH_TYPE");const l=k==="object"?K(segment):I(segment),slots=membersOf(c).get(key(l));if(!slots||slots.length!==1||slots[0].target?.sort!=="N")fail("JSON_PATH_NOT_FOUND");parent=slots[0];id=parent.target.id}return {id,parent}}
function erase(s,id){const out=[];for(const p of s.members(id)){out.push(action("deleteRelation",{id:p.id}),...erase(s,p.target.id))}out.push(action("deleteNode",{id}));return out}
function jsonEdit(s,op,root,alloc){
 s.canonical(root);
 if(op.op==="replace"){const {id,parent}=pathTo(s,root,op.path);if(sameValue(s.project(N(id)),op.value))return [s,{...result(s,s,"OK",null,null),trace:[]}];
  const plan=planValue(op.value,s,alloc);return atomic(s,[...plan.actions,parent?action("rebindRelation",{id:parent.id,target:N(plan.id)}):action("setRoots",{roots:[N(plan.id)]}),...erase(s,id)])}
 if(!op.path.length)fail("JSON_ROOT_MUTATION_UNSUPPORTED");
 const {id}=pathTo(s,root,op.path.slice(0,-1)),c=s.cells.get(id),segment=op.path.at(-1);
 const isArray=typeof segment==="number",l=isArray?I(segment):K(segment),slots=membersOf(c).get(key(l)),length=membersOf(c).size;
 const at=i=>membersOf(c).get(key(I(i)))?.[0]?.id;
 if(op.op==="remove"){if(c.kind!==(isArray?"array":"object"))fail("JSON_PATH_TYPE");if(!slots)fail("JSON_PATH_NOT_FOUND");const list=[action("deleteRelation",{id:slots[0].id}),...erase(s,slots[0].target.id)];
  if(isArray)for(let i=segment+1;i<length;i++)list.push(action("relabelRelation",{id:at(i),label:I(i-1)}));return atomic(s,list)}
 if(op.op!=="add")fail("OUT_OF_SCOPE_OP");
 const plan=planValue(op.value,s,alloc),p=alloc.take("P",plan.used.P);
 if(c.kind!==(isArray?"array":"object"))fail("JSON_PATH_TYPE");
 if(isArray&&segment>length)fail("JSON_INDEX_RANGE");if(!isArray&&slots)fail("JSON_KEY_EXISTS");
 if(isArray)for(let i=length-1;i>=segment;i--)plan.actions.push(action("relabelRelation",{id:at(i),label:I(i+1)}));
 plan.actions.push(action("createRelation",{id:p,owner:N(id),label:l,target:N(plan.id)}));return atomic(s,plan.actions)
}
export function initialize(f,hybrid,layout){
 if(layout!==undefined&&layout!=="lazy-members-v1")throw Error("OUT_OF_SCOPE_LAYOUT");
 const alloc=new Allocator();let s=new Store(hybrid,layout==="lazy-members-v1");
 if(f.state){for(const n of f.state.nodes)s.node(n.id,n.kind,n.payload);for(const p of f.state.relations)s.put(p.id,from(p.owner),p.label,from(p.target));s.roots=f.state.roots.map(from);s.used={N:new Set(f.state.used.N),P:new Set(f.state.used.P)};s.validate()}
 else{const plan=planValue(f.value,s,alloc);const [state,t]=atomic(s,[...plan.actions,action("setRoots",{roots:[N(plan.id)]})]);if(t.outcome.status!=="OK")throw Error("INIT_MISMATCH");s=state}
 const observe=()=>({G:s.G(),V:s.roots.map(root=>{try{return {status:"OK",value:s.project(root)}}catch(e){if(!e.diagnostic)throw e;return {status:"THROW",diagnostic:e.diagnostic}}}),allocator:{N:alloc.N,P:alloc.P}});
 return {observe,count:()=>s.count(),step(step){let transition;try{[s,transition]=step.api==="core"?one(s,step.action):step.api==="atomic"?atomic(s,step.action):jsonEdit(s,step.action,step.root?N(step.root):s.roots[0],alloc)}catch(e){if(!e.diagnostic)throw e;transition={outcome:{status:e.diagnostic==="OUT_OF_SCOPE_OP"?"OUT_OF_SCOPE_OP":"THROW",diagnostic:e.diagnostic}}}return transition}};
}
