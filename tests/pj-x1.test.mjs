// PJ-X1 R1, frozen protocol #55/7262691594. Isolated research; not normative.
import test from 'node:test';
import assert from 'node:assert/strict';
import {N,P,Key,Index,Role,createMOState,executeMO,executeMOAtomically,
  serializeLosslessMO,deserializeLosslessMO,projectPlainJSON,embedPlainJSON,
  applyJSONOperation,SequentialMOAllocator} from '../src/mo-reference.js';
const G=serializeLosslessMO,V=projectPlainJSON;
const ok=t=>{assert.equal(t.outcome.status,'OK',t.outcome.diagnostic);return t.state};
const emptyDelta={N:[],P:[]};
const ids=s=>[...s.relations].filter(([,r])=>r.owner.id===s.roots[0].id && r.label.kind==='index').sort((a,b)=>a[1].label.value-b[1].label.value).map(([id])=>id);
const embed=v=>{const allocator=new SequentialMOAllocator();return {s:embedPlainJSON(v,{allocator}).state,allocator}};
const edit=(s,allocator,op,i,value)=>applyJSONOperation(s,{op,path:[i],value},{allocator});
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
 s.remove(2);s.remove(3);if(profile==='S1'){assert.equal(s.shrink(1),'REJECT');s.refs.delete(q)}
 assert.equal(s.shrink(1),'OK');assert.equal(s.shrink(5),'OK');if(profile==='S1'){assert.notEqual(s.coordinate(1),c);assert(s.used.has(c))}
 const big=new Sparse(1_000_000_000,profile);big.bind(0,null);big.bind(999_999_999,7);assert.deepEqual(big.query(999_999_999),['BOUND',7]);assert.deepEqual(big.query(1),['ABSENT']);assert.throws(()=>big.strictV(),/SPARSE_OR_UNBOUND/);assert(big.records()<=1024);
 console.log('PJ-X1 sparse',JSON.stringify({profile,size:big.size,L:big.members.size,Pmat:big.records(),acquired:big.coords.size,used:big.used.size,U_sem:'N/A',U_phys:'N/A'}));
});
test('PJ-X1 W1 shapes and G control',()=>{
 const cases=[null,[],[null],[[null]],[null,null],[[],[]],[[],[null]],[[null],[null]],[1,1],0,1,'',{}, {'0':0,'':1,'/':null,'~':[]}];
 for(const j of cases){const {s}=embed(j);assert.deepEqual(V(s),j);assert.equal(G(deserializeLosslessMO(G(s))),G(s));assert.equal(s.relations.size,s.nodes.size-1)}
 assert.equal(new Set(cases.map(j=>JSON.stringify(j))).size,cases.length);
});
test('PJ-X1 bounded dense differential: array reference and P persistence',()=>{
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
 console.log('PJ-X1 dense',JSON.stringify({fixtures,transitions,accepted,throws}));
});
