// Frozen B01/B02/B03 and M01..M16, #57/7353688204.
import test from 'node:test';
import assert from 'node:assert/strict';
import {SparseCarrier,encode,decode} from '../research/pj-x2b/sparse.mjs';

// Independent literal ledger, not candidate execution. All names are local to
// their container; [container, local typed ID] is the semantic identity.
const init=(container,profile,size)=>({version:1,container,profile,size,members:[],coords:[],refs:[],used:[],serial:0});
const actual=s=>({version:1,container:s.container,profile:s.profile,size:s.size,
  members:[...s.members].map(([i,m])=>m.bound?[i,m.id,m.bound,m.value]:[i,m.id,m.bound]).sort((a,b)=>a[0]-b[0]),
  coords:[...s.coords].sort((a,b)=>a[0]-b[0]),
  refs:[...s.refs].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0),
  used:[...s.used].sort((a,b)=>Number(a.slice(1))-Number(b.slice(1))),serial:s.serial});
const measure=g=>({L:g.members.length,Cdom:g.size,Cacq:g.coords.length,refs:g.refs.length,
  used:g.used.length,serial:g.serial,Pmat:1+g.members.length+g.coords.length+g.refs.length+g.used.length});
function events(before,after) {
  const handles=g=>[...g.members.map(r=>r[1]),...g.coords.map(r=>r[1]),...g.refs.map(r=>r[0])].map(id=>g.container+':'+id).sort();
  const a=handles(before),b=handles(after);
  return {born:b.filter(id=>!a.includes(id)),dead:a.filter(id=>!b.includes(id)),
    persistence:a.filter(id=>b.includes(id)),usedGrowth:after.used.filter(id=>!before.used.includes(id)),
    serialDelta:after.serial-before.serial};
}
function observe(s,g,big=false) {
  assert.deepEqual(actual(s),g);
  // Raw storage schema: no unaccounted persistent tables or row fields.
  assert.deepEqual(Object.keys(s).sort(),['container','profile','size','serial','members','coords','refs','used'].sort());
  for(const m of s.members.values())assert.deepEqual(Object.keys(m).sort(),m.bound?['bound','id','value']:['bound','id']);
  const raw=encode(s);
  assert.equal(raw,JSON.stringify(g));
  const parsed=JSON.parse(raw);
  assert.deepEqual(measure(parsed),s.metrics());
  assert.equal(s.records(),measure(g).Pmat);
  const round=decode(raw);
  assert.notEqual(round,s);assert.notEqual(round.members,s.members);assert.notEqual(round.used,s.used);
  assert.deepEqual(actual(round),g);assert.equal(encode(round),raw);
  assert.equal(encode(s),raw);
  if(big){
    // Logical row counts, not JS heap. Codec simultaneously may have parsed,
    // reconstructed and re-encoded model rows; conservatively count 4 copies.
    assert(s.records()<=1024);assert(4*measure(parsed).Pmat<=1024);
    assert(raw.length<4096);
  }
}
function harness(id,profile,initial,big=false) {
  const models=Object.fromEntries(initial.map(([name,size])=>[name,init(name,profile,size)]));
  const carriers=Object.fromEntries(initial.map(([name,size])=>[name,new SparseCarrier(name,profile,size)]));
  const ledger=[];
  for(const name of Object.keys(models))observe(carriers[name],models[name],big);
  function step(name,op,args,want,patch={},throws=false){
    const s=carriers[name], before=actual(s), expectedBefore=models[name];
    const expectedAfter={...expectedBefore,...patch};
    // All changes are explicit literal ledger data, not an algorithm executing op.
    let result,threw=false;
    try{result=s[op](...args)}catch(e){threw=true;result=e.message}
    assert.equal(threw,throws,op);assert.deepEqual(result,want,op);
    assert.deepEqual(actual(s),expectedAfter,op);
    const delta=events(before,actual(s)),expectedDelta=events(expectedBefore,expectedAfter);
    assert.deepEqual(delta,expectedDelta);
    models[name]=expectedAfter;
    for(const n of Object.keys(models))observe(carriers[n],models[n],big);
    ledger.push({name,op,args,result,channel:threw?'THROW':result==='OUT_OF_SCOPE'?'PROFILE_REFUSAL':
      ['OOB','REJECT','INVALID_SIZE'].includes(result)?'REJECT':'RETURN',delta,
      before:measure(before),after:measure(expectedAfter)});
  }
  function finish(count,refusals){
    assert.equal(ledger.length,count);
    assert.equal(ledger.filter(x=>x.channel==='PROFILE_REFUSAL').length,refusals);
    console.log('PJ-X2b',JSON.stringify({id,profile,steps:count,refusals,matched:count-refusals,
      final:Object.fromEntries(Object.entries(models).map(([n,g])=>[n,measure(g)])),ledger}));
  }
  return {step,finish};
}
for(const profile of ['S0','S1']){
  const one=profile==='S1';
  test('PJ-X2b B01 '+profile,()=>{
    const h=harness('B01',profile,[['A',5]]);
    const step=(...args)=>h.step('A',...args);
    const coord=one?'c1':['A',1], o=one?'o3':'o1', o2=one?'o4':'o2';
    const base=one?['c1','q2']:[], first=[...base,o], both=[...first,o2];
    step('query',[1],['ABSENT']);
    step('coordinate',[1],coord,one?{coords:[[1,'c1']],used:['c1'],serial:1}:{});
    step('ref',[1],one?'q2':'OUT_OF_SCOPE',one?{refs:[['q2','c1']],used:base,serial:2}:{});
    step('bind',[1,0],o,{members:[[1,o,true,0]],used:first,serial:first.length});
    step('bind',[1,0],o);
    step('bind',[1,7],o,{members:[[1,o,true,7]]});
    step('unbind',[1],o,{members:[[1,o,false]]});
    step('query',[1],['UNBOUND']);
    step('bind',[1,null],o,{members:[[1,o,true,null]]});
    step('query',[1],['BOUND_NULL']);
    step('shrink',[1],'REJECT');
    step('remove',[1],true,{members:[]});
    step('query',[1],['ABSENT']);
    step('bind',[1,1],o2,{members:[[1,o2,true,1]],used:both,serial:both.length});
    step('remove',[1],true,{members:[]});
    if(one){
      step('shrink',[1],'REJECT');
      step('release',['q2'],true,{refs:[]});
    }
    step('shrink',[1],'OK',{size:1,coords:[]});
    step('query',[1],['OOB']);
    step('shrink',[5],'OK',{size:5});
    step('coordinate',[1],one?'c5':['A',1],one?{coords:[[1,'c5']],used:[...both,'c5'],serial:5}:{});
    step('query',[1],['ABSENT']);
    h.finish(one?22:20,one?0:1);
  });
  test('PJ-X2b B02 '+profile,()=>{
    const h=harness('B02',profile,[['A',0],['B',0]]);
    const s=h.step;
    s('A','query',[0],['OOB']);
    s('A','coordinate',[0],'OOB');
    s('A','bind',[0,7],'OOB');
    s('A','shrink',[5],'OK',{size:5});
    s('B','shrink',[5],'OK',{size:5});
    s('A','bind',[0,null],'o1',{members:[[0,'o1',true,null]],used:['o1'],serial:1});
    s('B','bind',[0,null],'o1',{members:[[0,'o1',true,null]],used:['o1'],serial:1});
    s('A','bind',[0,7],'o1',{members:[[0,'o1',true,7]]});
    s('B','query',[0],['BOUND_NULL']);
    s('A','query',[0],['BOUND',7]);
    s('A','query',[4],['ABSENT']);
    s('A','shrink',[-1],'INVALID_SIZE');
    s('A','shrink',[0],'REJECT');
    s('A','remove',[0],true,{members:[]});
    s('A','shrink',[0],'OK',{size:0});
    s('B','query',[0],['BOUND_NULL']);
    h.finish(16,0);
  });
  test('PJ-X2b B03 '+profile,()=>{
    const h=harness('B03',profile,[['A',1000000000]],true);
    const s=(...args)=>h.step('A',...args);
    s('bind',[0,null],'o1',{members:[[0,'o1',true,null]],used:['o1'],serial:1});
    s('bind',[999999999,7],'o2',{members:[[0,'o1',true,null],[999999999,'o2',true,7]],used:['o1','o2'],serial:2});
    s('query',[0],['BOUND_NULL']);
    s('query',[1],['ABSENT']);
    s('query',[999999999],['BOUND',7]);
    s('query',[1000000000],['OOB']);
    s('strictV',[],'SPARSE_OR_UNBOUND',{},true);
    h.finish(7,0);
  });
}

// Mutations fixed before execution; source states separately checked against
// the B03 S0 and B01 S1 literal ledger.
const bad=[
 ['M01',null,g=>g.replace('"size":1000000000','"size":1000000000,"size":1000000000')],
 ['M02',g=>{g.extra=true}],
 ['M03',null,g=>' '+g],
 ['M04',g=>{g.size=-1}],
 ['M05',g=>{g.members[1][0]=g.size}],
 ['M06',g=>{g.members[1][0]=g.members[0][0]}],
 ['M07',g=>{g.members[1][1]=g.members[0][1]}],
 ['M08',g=>{g.members[0].pop()}],
 ['M09',g=>{g.members[0][2]=false}],
 ['M10',g=>{g.used=['o1'];g.serial=1}],
 ['M11',g=>{g.serial++}],
 ['M12',g=>{g.refs[0][1]='c99'},null,true],
 ['M13',g=>{g.coords=[[1,'c3']];g.used.push('c3');g.serial=3}],
 ['M14',g=>{g.coords.push([1,'c4']);g.used.push('c4');g.serial=4},null,true],
 ['M15',g=>{g.members[0][1]='q1';g.used[0]='q1'}],
 ['M16',g=>{g.members.reverse()}],
];
assert.equal(bad.length,16);
for(const [id,mutate,rawMutation,one] of bad)test('PJ-X2b malformed '+id,()=>{
  const s=new SparseCarrier('A',one?'S1':'S0',one?5:1000000000);
  if(one){s.coordinate(1);s.ref(1);s.bind(1,0);
    observe(s,{...init('A','S1',5),members:[[1,'o3',true,0]],coords:[[1,'c1']],refs:[['q2','c1']],used:['c1','q2','o3'],serial:3});
  }else{s.bind(0,null);s.bind(999999999,7);
    observe(s,{...init('A','S0',1000000000),members:[[0,'o1',true,null],[999999999,'o2',true,7]],used:['o1','o2'],serial:2},true);
  }
  const raw=encode(s), g=JSON.parse(raw), other=decode(raw);
  let broken;
  if(rawMutation)broken=rawMutation(raw);else{mutate(g);broken=JSON.stringify(g)}
  assert.notEqual(broken,raw);
  assert.throws(()=>decode(broken),/SPARSE_CODEC_INVALID/);
  assert.equal(encode(s),raw);assert.equal(encode(other),raw);
  console.log('PJ-X2b malformed rejection',id);
});
