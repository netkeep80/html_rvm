// PJ-X1 R3, frozen protocol #55/7262691594. Isolated research; not normative.
import test from 'node:test';
import assert from 'node:assert/strict';
import {N,P,Key,Index,Role,createMOState,executeMO as rawCore,executeMOAtomically as rawAtomic,
  serializeLosslessMO,deserializeLosslessMO,projectPlainJSON,embedPlainJSON,
  applyJSONOperation as rawEdit,SequentialMOAllocator} from '../src/mo-reference.js';
const G=serializeLosslessMO,V=projectPlainJSON;
const ok=t=>{assert.equal(t.outcome.status,'OK',t.outcome.diagnostic);return t.state};
const emptyDelta={N:[],P:[]};
const ids=s=>[...s.relations].filter(([,r])=>r.owner.id===s.roots[0].id && r.label.kind==='index').sort((a,b)=>a[1].label.value-b[1].label.value).map(([id])=>id);
const embed=v=>{const allocator=new SequentialMOAllocator();return {s:embedPlainJSON(v,{allocator}).state,allocator}};
// Expected states and traces are constructed without calling R0 execution.
const counts=s=>[s.nodes.size,s.relations.size], counters=a=>[a.nodeCounter,a.relationCounter];
function copy(s){return {nodes:new Map([...s.nodes].map(([k,v])=>[k,{...v}])),relations:new Map([...s.relations].map(([k,v])=>[k,{...v}])),roots:[...s.roots],used:{N:new Set(s.used.N),P:new Set(s.used.P)}}}
function delta(a,b){
 const born={N:[],P:[]},dead={N:[],P:[]},persistence={N:[],P:[]};
 for(const [sort,field] of [['N','nodes'],['P','relations']]){
  const x=[...a[field].keys()].sort(),y=[...b[field].keys()].sort();
  born[sort]=y.filter(k=>!a[field].has(k));dead[sort]=x.filter(k=>!b[field].has(k));persistence[sort]=x.filter(k=>b[field].has(k)).map(k=>[k,k]);
 }return {born,dead,persistence};
}
function predictCore(s,a,diagnostic=null){
 const next=copy(s);let ret=null;
 if(!diagnostic){
  switch(a.op){
   case 'createNode':next.nodes.set(a.id,{kind:a.kind,payload:a.payload??null});next.used.N.add(a.id);ret=N(a.id);break;
   case 'createRelation':next.relations.set(a.id,{owner:a.owner,label:a.label,bound:a.target!=null,target:a.target??null});next.used.P.add(a.id);ret=P(a.id);break;
   case 'rebindRelation':Object.assign(next.relations.get(a.id),{bound:a.target!=null,target:a.target??null});ret=P(a.id);break;
   case 'relabelRelation':next.relations.get(a.id).label=a.label;ret=P(a.id);break;
   case 'setNode':next.nodes.set(a.id,{kind:a.kind,payload:a.payload});ret=N(a.id);break;
   case 'deleteNode':next.nodes.delete(a.id);ret=N(a.id);break;
   case 'deleteRelation':next.relations.delete(a.id);ret=P(a.id);break;
   default:throw Error('oracle action outside X1: '+a.op);
  }
 }
 return {state:next,...delta(s,next),outcome:{status:diagnostic?'REJECT':'OK',diagnostic,return:ret,semanticChange:!diagnostic&&G(s)!==G(next)}};
}
function checkTransition(t,e,trace){
 assert.equal(G(t.state),G(e.state));assert.deepEqual(t.state,e.state);
 for(const k of ['outcome','persistence','born','dead'])assert.deepEqual(t[k],e[k]);
 if(trace===undefined)assert.equal(Object.hasOwn(t,'trace'),false);else assert.deepEqual(t.trace,trace);
 assert.equal(Object.hasOwn(t,'attemptedTrace'),false);
}
function executeMO(s,a){
 const before=G(s),diagnostic=['deleteRelation','reassert'].includes(a.op)&&a.id==='p'?'RELATION_REFERENCED':null;
 const e=predictCore(s,a,diagnostic),t=rawCore(s,a);checkTransition(t,e);assert.equal(G(s),before);
 if(diagnostic)assert.equal(t.state,s);
 console.log('PJ-X1 core accounting',JSON.stringify({op:a.op,status:e.outcome.status,before:counts(s),after:counts(t.state),born:e.born,dead:e.dead}));
 return t;
}
function predictAtomic(s,actions){
 let current=s;const trace=[];
 for(const a of actions){
  const e=predictCore(current,a);trace.push({action:a,outcome:e.outcome,persistence:e.persistence,born:e.born,dead:e.dead});current=e.state;
 }
 return {state:current,...delta(s,current),outcome:{status:'OK',diagnostic:null,return:null,semanticChange:G(current)!==G(s)},trace};
}
function executeMOAtomically(s,actions){
 const e=predictAtomic(s,actions),before=G(s),t=rawAtomic(s,actions);checkTransition(t,e,e.trace);assert.equal(G(s),before);return t;
}
const denseStats={};
function edit(s,allocator,op,i,value){
 const before=G(s),old=ids(s),j=V(s),n=old.length,c=counters(allocator);
 const actions=[],newN='N$'+c[0],newP='P$'+c[1],root=s.roots[0];
 const same=op==='replace'&&i<n&&Object.is(j[i],value);
 const diagnostic=i>=n&&op!=='add'?'JSON_PATH_NOT_FOUND':i>n&&op==='add'?'JSON_INDEX_RANGE':null;
 const effect=op==='add'?[1,1]:op==='replace'&&!same&&!diagnostic?[1,0]:[0,0];
 const key=op+':'+(diagnostic?'THROW':same?'NOOP':'OK');
 const stat=denseStats[key]??={transitions:0,beforeN:0,beforeP:0,afterN:0,afterP:0,bornN:0,bornP:0,deadN:0,deadP:0,allocatorN:0,allocatorP:0};
 const record=(next,born,dead)=>{stat.transitions++;stat.beforeN+=s.nodes.size;stat.beforeP+=s.relations.size;stat.afterN+=next.nodes.size;stat.afterP+=next.relations.size;stat.bornN+=born.N.length;stat.bornP+=born.P.length;stat.deadN+=dead.N.length;stat.deadP+=dead.P.length;stat.allocatorN+=effect[0];stat.allocatorP+=effect[1]};
 if(diagnostic){
  let error;try{rawEdit(s,{op,path:[i],value},{allocator})}catch(e){error=e}
  assert.equal(error?.diagnostic,diagnostic);assert.equal(G(s),before);assert.deepEqual(counters(allocator),c.map((v,k)=>v+effect[k]));record(s,emptyDelta,emptyDelta);throw error;
 }
 if(!same){
  if(op!=='remove')actions.push({op:'createNode',id:newN,kind:value===null?'null':typeof value,payload:value});
  if(op==='add'){
   for(let k=n-1;k>=i;k--)actions.push({op:'relabelRelation',id:old[k],label:Index(k+1)});
   actions.push({op:'createRelation',id:newP,owner:root,label:Index(i),target:N(newN)});
  }else{
   const target=s.relations.get(old[i]).target.id;
   actions.push(op==='replace'?{op:'rebindRelation',id:old[i],target:N(newN)}:{op:'deleteRelation',id:old[i]});
   actions.push({op:'deleteNode',id:target});
   if(op==='remove')for(let k=i+1;k<n;k++)actions.push({op:'relabelRelation',id:old[k],label:Index(k-1)});
  }
 }
 const e=predictAtomic(s,actions),t=rawEdit(s,{op,path:[i],value},{allocator});
 checkTransition(t,e,e.trace);assert.equal(G(s),before);assert.deepEqual(counters(allocator),c.map((v,k)=>v+effect[k]));record(t.state,t.born,t.dead);return t;
}
function rejected(s,t,diagnostic){assert.equal(t.outcome.status,'REJECT');assert.equal(t.outcome.diagnostic,diagnostic);assert.equal(G(t.state),G(s));assert.deepEqual(t.born,emptyDelta);assert.deepEqual(t.dead,emptyDelta);}
function checkDelta(s,t){
 for(const [sort,field] of [['N','nodes'],['P','relations']]){
  const old=[...s[field].keys()], next=[...t.state[field].keys()];
  assert.deepEqual([...t.born[sort]].sort(),next.filter(x=>!s[field].has(x)).sort());
  assert.deepEqual([...t.dead[sort]].sort(),old.filter(x=>!t.state[field].has(x)).sort());
  assert.deepEqual(t.persistence[sort].map(x=>[...x]).sort(),old.filter(x=>t.state[field].has(x)).map(x=>[x,x]).sort());
  for(const x of t.born[sort])assert.equal(s.used[sort].has(x),false);
  for(const x of s.used[sort])assert(t.state.used[sort].has(x));
 }
}
test('PJ-X1 W4a lifetime and same-value no-op',()=>{
 let {s,allocator}=embed(['a','b']); const [a,b]=ids(s); const na=s.relations.get(a).target.id;
 function step(op,i,v){const t=edit(s,allocator,op,i,v);checkDelta(s,t);s=ok(t);return t}
 step('add',0,'x');assert.deepEqual(ids(s).slice(1),[a,b]);assert.deepEqual(V(s),['x','a','b']);
 step('replace',1,'y');assert.equal(ids(s)[1],a);assert(!s.nodes.has(na));assert(s.used.N.has(na));
 const before=G(s);const t=step('replace',1,'y');assert.equal(G(s),before);assert.equal(t.outcome.semanticChange,false);assert.deepEqual(t.trace,[]);
 step('remove',1);assert.equal(ids(s)[1],b);assert(!s.relations.has(a));assert(s.used.P.has(a));
 step('add',1,'z');assert.notEqual(ids(s)[1],a);assert.equal(ids(s)[2],b);assert.deepEqual(V(s),['x','z','b']);
});
test('PJ-X1 allocator rejection is separate from semantic rollback',()=>{
 const {s,allocator}=embed(['a']);const before=G(s),c=[allocator.nodeCounter,allocator.relationCounter];
 assert.throws(()=>edit(s,allocator,'add',2,'x'),e=>e.diagnostic==='JSON_INDEX_RANGE');
 assert.equal(G(s),before);assert.deepEqual([allocator.nodeCounter,allocator.relationCounter],c.map(x=>x+1));
 console.log('PJ-X1 allocator',JSON.stringify({before:c,after:[allocator.nodeCounter,allocator.relationCounter]}));
});
for(const same of [false,true])test('PJ-X1 W7a relation over P samePayload='+same,()=>{
 let s=createMOState();for(const id of ['n','a','b'])s=ok(executeMO(s,{op:'createNode',id,kind:'string',payload:id==='b'&&same?'a':id}));
 s=ok(executeMO(s,{op:'createRelation',id:'p',owner:N('n'),label:Role('p'),target:N('a')}));
 s=ok(executeMO(s,{op:'createRelation',id:'q',owner:N('n'),label:Role('q'),target:P('p')}));
 const t=executeMO(s,{op:'rebindRelation',id:'p',target:N('b')});checkDelta(s,t);s=ok(t);
 assert.deepEqual(s.relations.get('q').target,P('p'));assert.deepEqual(s.relations.get('p').target,N('b'));assert.equal(t.outcome.semanticChange,true);
 rejected(s,executeMO(s,{op:'deleteRelation',id:'p'}),'RELATION_REFERENCED');
 rejected(s,executeMO(s,{op:'reassert',id:'p',freshId:'p2'}),'RELATION_REFERENCED');
 for(const action of [{op:'deleteRelation',id:'p'},{op:'reassert',id:'p',freshId:'p2'}]){
  const before=G(s),t=rawAtomic(s,[{op:'createNode',id:'tentative',kind:'string',payload:'x'},action]);
  const e={state:s,...delta(s,s),outcome:{status:'REJECT',diagnostic:'RELATION_REFERENCED',return:null,semanticChange:false}};
  checkTransition(t,e,[]);assert.equal(t.state,s);assert.equal(G(s),before);assert(!s.used.N.has('tentative'));assert(!s.used.P.has('p2'));
 }
});
test('PJ-X1 W2a alias resolution by owner, not path',()=>{
 let {s}=embed({A:[1,2,3],B:[1,2,3]}); const root=s.roots[0].id;
 const find=(owner,key)=>[...s.relations].find(([,r])=>r.owner.id===owner&&r.label.value===key);
 const [pa,ra]=find(root,'A'),[pb,rb]=find(root,'B');const na=ra.target.id,nb=rb.target.id;
 const [ca]=find(na,1),[cb]=find(nb,1);assert.notEqual(ca,cb);
 const t=executeMO(s,{op:'rebindRelation',id:pb,target:N(na)});checkDelta(s,t);s=ok(t);
 assert.notEqual(pa,pb);assert.equal(find(find(root,'A')[1].target.id,1)[0],find(find(root,'B')[1].target.id,1)[0]);assert(s.nodes.has(nb));assert(s.relations.has(cb));
 assert.deepEqual(V(s),{A:[1,2,3],B:[1,2,3]});
 const target=find(na,1)[1].target.id;s=ok(executeMO(s,{op:'setNode',id:target,kind:'number',payload:9}));assert.deepEqual(V(s),{A:[1,9,3],B:[1,9,3]});
});
test('PJ-X1 equal-V permutation',()=>{
 let {s}=embed([1,1]);const [a,b]=ids(s);const before=G(s);
 const t=executeMOAtomically(s,[{op:'relabelRelation',id:a,label:Index(2)},{op:'relabelRelation',id:b,label:Index(0)},{op:'relabelRelation',id:a,label:Index(1)}]);
 checkDelta(s,t);s=ok(t);assert.deepEqual(ids(s),[b,a]);assert.deepEqual(V(s),[1,1]);assert.notEqual(G(s),before);assert.deepEqual(t.born,emptyDelta);assert.deepEqual(t.dead,emptyDelta);
});
// Experimental sparse carrier, explicit finite records, no runtime coupling.
// Not a second independent oracle: hand-derived observations below discriminate S0/S1.
class Sparse {
 constructor(size,profile){this.size=size;this.profile=profile;this.members=new Map();this.coords=new Map();this.refs=new Map();this.used=new Set();this.serial=0;}
 fresh(prefix){const id=prefix+ ++this.serial;this.used.add(id);return id;}
 inRange(i){return Number.isSafeInteger(i)&&i>=0&&i<this.size}
 coordinate(i){if(!this.inRange(i))return 'OOB';if(this.profile==='S0')return ['A',i];if(!this.coords.has(i))this.coords.set(i,this.fresh('c'));return this.coords.get(i)}
 query(i){if(!this.inRange(i))return ['OOB'];const m=this.members.get(i);if(!m)return ['ABSENT'];if(!m.bound)return ['UNBOUND'];return m.value===null?['BOUND_NULL']:['BOUND',m.value]}
 bind(i,value){if(!this.inRange(i))return 'OOB';let m=this.members.get(i);if(!m){m={id:this.fresh('o')};this.members.set(i,m)}m.bound=true;m.value=value;return m.id}
 unbind(i){const m=this.members.get(i);if(!m)return 'ABSENT';m.bound=false;delete m.value;return m.id}
 remove(i){return this.members.delete(i)}
 ref(i){if(!this.inRange(i))return 'OOB';if(this.profile==='S0')return 'OUT_OF_SCOPE';const q=this.fresh('q');this.refs.set(q,this.coordinate(i));return q}
 release(q){return this.refs.delete(q)}
 shrink(n){if(!Number.isSafeInteger(n)||n<0)return 'INVALID_SIZE';if([...this.members.keys()].some(i=>i>=n)||[...this.coords].some(([i,c])=>i>=n&&[...this.refs.values()].includes(c)))return 'REJECT';for(const i of this.coords.keys())if(i>=n)this.coords.delete(i);this.size=n;return 'OK'}
 G(){return JSON.stringify({profile:this.profile,size:this.size,members:[...this.members],coords:[...this.coords],refs:[...this.refs],used:[...this.used],serial:this.serial})}
 records(){return 1+this.members.size+this.coords.size+this.refs.size+this.used.size}
 strictV(){if(this.members.size!==this.size||[...this.members.values()].some(m=>!m.bound))throw Error('SPARSE_OR_UNBOUND');return Array.from({length:this.size},(_,i)=>this.members.get(i).value)}
}
for(const profile of ['S0','S1'])test('PJ-X1 W5/W6 sparse '+profile,()=>{
 const s=new Sparse(5,profile);s.bind(0,null);s.bind(2,7);s.bind(3,1);s.unbind(3);
 assert.deepEqual(Array.from({length:6},(_,i)=>s.query(i)),[['BOUND_NULL'],['ABSENT'],['BOUND',7],['UNBOUND'],['ABSENT'],['OOB']]);
 const c=s.coordinate(1);assert.deepEqual(s.coordinate(1),c);const q=s.ref(1);
 if(profile==='S0')assert.equal(q,'OUT_OF_SCOPE');else {assert.equal(s.refs.get(q),c);assert.deepEqual(s.query(1),['ABSENT'])}
 const o=s.bind(1,0);assert.equal(s.unbind(1),o);s.remove(1);const o2=s.bind(1,1);assert.notEqual(o,o2);s.remove(1);assert(s.used.has(o));
 if(profile==='S1')assert.equal(s.refs.get(q),s.coordinate(1));
 assert.throws(()=>s.strictV(),/SPARSE_OR_UNBOUND/);const before=s.G();assert.equal(s.shrink(1),'REJECT');assert.equal(s.G(),before);
 s.remove(2);s.remove(3);if(profile==='S1'){assert.equal(s.shrink(1),'REJECT');s.release(q)}
 assert.equal(s.shrink(1),'OK');assert.equal(s.shrink(5),'OK');if(profile==='S1'){assert.notEqual(s.coordinate(1),c);assert(s.used.has(c))}
 const big=new Sparse(1_000_000_000,profile);big.bind(0,null);big.bind(999_999_999,7);assert.deepEqual(big.query(999_999_999),['BOUND',7]);assert.deepEqual(big.query(1),['ABSENT']);assert.throws(()=>big.strictV(),/SPARSE_OR_UNBOUND/);assert(big.records()<=1024);
 console.log('PJ-X1 sparse',JSON.stringify({profile,size:big.size,L:big.members.size,Pmat:big.records(),acquired:big.coords.size,used:big.used.size,U_sem:'N/A',U_phys:'N/A'}));
});
test('PJ-X1 W1 shapes and G control',()=>{
 const cases=[null,[],[null],[[null]],[null,null],[[],[]],[[],[null]],[[null],[null]],[1,1],0,1,'',{}, {'0':0,'':1,'/':null,'~':[]}];
 for(const j of cases){const {s}=embed(j);assert.deepEqual(V(s),j);assert.equal(G(deserializeLosslessMO(G(s))),G(s));assert.equal(s.relations.size,s.nodes.size-1);console.log('PJ-X1 shape accounting',JSON.stringify({j,N:s.nodes.size,P:s.relations.size}))}
 assert.equal(new Set(cases.map(j=>JSON.stringify(j))).size,cases.length);
});
test('PJ-X1 bounded dense differential: array reference and P persistence',()=>{
 for(const k of Object.keys(denseStats))delete denseStats[k];
 const atoms=[null,0,1];let fixtures=0,transitions=0,accepted=0,throws=0;
 function* words(n){if(n===0){yield [];return}for(const x of atoms)for(const w of words(n-1))yield [x,...w]}
 for(let n=0;n<=3;n++)for(const j of words(n)){fixtures++;
 for(const op of ['add','replace','remove'])for(let i=0;i<=n;i++)for(const value of op==='remove'?[undefined]:atoms){
  transitions++;const {s,allocator}=embed(j),old=ids(s),before=G(s);const expected=j.slice();
  const label=JSON.stringify({j,op,i,value});
  if(op!=='add'&&i===n){assert.throws(()=>edit(s,allocator,op,i,value),e=>e.diagnostic==='JSON_PATH_NOT_FOUND',label);assert.equal(G(s),before,label);throws++;continue}
  if(op==='add')expected.splice(i,0,value);else if(op==='replace')expected[i]=value;else expected.splice(i,1);
  const t=edit(s,allocator,op,i,value),next=ok(t),now=ids(next);checkDelta(s,t);assert.deepEqual(V(next),expected,label);
  if(op==='add'){assert.deepEqual(now.filter((_,k)=>k!==i),old,label);assert(!s.used.P.has(now[i]),label)}
  else if(op==='remove'){assert.deepEqual(now,old.filter((_,k)=>k!==i),label);assert(next.used.P.has(old[i]),label)}
  else {assert.deepEqual(now,old,label);if(Object.is(j[i],value)){assert.equal(G(next),before,label);assert.equal(t.outcome.semanticChange,false,label)}else assert.notEqual(next.relations.get(old[i]).target.id,s.relations.get(old[i]).target.id,label)}
  accepted++;
 }}
 assert.equal(fixtures,40);assert.equal(transitions,994);assert.equal(throws,160);assert.equal(accepted,834);
 console.log('PJ-X1 dense',JSON.stringify({fixtures,transitions,accepted,throws,accounting:denseStats,U_sem:'N/A',U_phys:'N/A',bytes:'N/A',time:'N/A'}));
});

// Literal event-ledger oracle: expected events and state are scripted independently of Sparse.
// Actual ledger is a semantic observation of calls, not a claim about internal traces.
for(const profile of ['S0','S1'])test('PJ-X1 R3 independent sparse event ledger '+profile,()=>{
 const s=new Sparse(5,profile),ledger=[],expectedLedger=[];
 const S1=profile==='S1',o=S1?'o3':'o1',o2=S1?'o4':'o2';
 const c=S1?[[1,'c1']]:[],q=S1?[['q2','c1']]:[],base=S1?['c1','q2']:[];
 const m=(id,value)=>({id,bound:true,value}),u=id=>({id,bound:false});
 function step(name,args,result,event,size,members,coords,refs,used,serial){
  const before=JSON.parse(s.G()),actual=s[name](...args),after=JSON.parse(s.G());
  assert.deepEqual(actual,result);
  const eventOf=(field,old,next)=>{const a=new Set(old.map(x=>x[1]?.id??(field==='refs'?x[0]:x[1]))),b=new Set(next.map(x=>x[1]?.id??(field==='refs'?x[0]:x[1])));return {born:[...b].filter(x=>!a.has(x)),dead:[...a].filter(x=>!b.has(x))}};
  const changes={members:eventOf('members',before.members,after.members),coords:eventOf('coords',before.coords,after.coords),refs:eventOf('refs',before.refs,after.refs)};
  ledger.push({name,args,result:actual,changes,allocated:after.used.filter(x=>!before.used.includes(x)),size:[before.size,after.size]});
  expectedLedger.push({name,args,result,changes:{members:{born:[],dead:[]},coords:{born:[],dead:[]},refs:{born:[],dead:[]},...event.changes},allocated:event.allocated??[],size:event.size??[size,size]});
  assert.deepEqual(ledger,expectedLedger);
  assert.deepEqual(after,{profile,size,members,coords,refs,used,serial});
  assert.deepEqual([...s.members],members);assert.deepEqual([...s.coords],coords);assert.deepEqual([...s.refs],refs);
  assert.equal(s.records(),1+members.length+coords.length+refs.length+used.length);
  assert.equal(s.serial,serial);assert.deepEqual([...s.used],used);
 }
 const ev=(field,born=[],dead=[],allocated=born)=>({changes:{[field]:{born,dead}},allocated});
 step('coordinate',[1],S1?'c1':['A',1],S1?ev('coords',['c1']):{},5,[],c,[],S1?['c1']:[],S1?1:0);
 step('ref',[1],S1?'q2':'OUT_OF_SCOPE',S1?ev('refs',['q2']):{},5,[],c,q,base,base.length);
 step('bind',[1,0],o,ev('members',[o]),5,[[1,m(o,0)]],c,q,[...base,o],base.length+1);
 step('bind',[1,0],o,{},5,[[1,m(o,0)]],c,q,[...base,o],base.length+1);
 step('bind',[1,7],o,{},5,[[1,m(o,7)]],c,q,[...base,o],base.length+1);
 step('unbind',[1],o,{},5,[[1,u(o)]],c,q,[...base,o],base.length+1);
 step('bind',[1,null],o,{},5,[[1,m(o,null)]],c,q,[...base,o],base.length+1);
 step('shrink',[1],'REJECT',{},5,[[1,m(o,null)]],c,q,[...base,o],base.length+1);
 step('remove',[1],true,ev('members',[],[o],[]),5,[],c,q,[...base,o],base.length+1);
 step('bind',[1,1],o2,ev('members',[o2]),5,[[1,m(o2,1)]],c,q,[...base,o,o2],base.length+2);
 const used=[...base,o,o2];
 step('remove',[1],true,ev('members',[],[o2],[]),5,[],c,q,used,used.length);
 if(S1){
  step('shrink',[1],'REJECT',{},5,[],c,q,used,used.length);
  step('release',['q2'],true,ev('refs',[],['q2'],[]),5,[],c,[],used,used.length);
 }
 step('shrink',[1],'OK',{...(S1?ev('coords',[],['c1'],[]):{}),size:[5,1]},1,[],[],[],used,used.length);
 step('shrink',[5],'OK',{size:[1,5]},5,[],[],[],used,used.length);
 step('coordinate',[1],S1?'c5':['A',1],S1?ev('coords',['c5']):{},5,[],S1?[[1,'c5']]:[],[],S1?[...used,'c5']:used,used.length+(S1?1:0));
 console.log('PJ-X1 sparse ledger',JSON.stringify({profile,ledger,accounting:{L:s.members.size,Pmat:s.records(),used:s.used.size,acquired:s.coords.size,serial:s.serial,N:'N/A',P:'N/A',U_sem:'N/A',U_phys:'N/A'}}));
});
