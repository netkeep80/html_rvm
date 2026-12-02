import test from "node:test";
import assert from "node:assert/strict";
import {encode,observe,delta,immutableBinding} from "../research/pj-x2c/account.mjs";
const modes=["I","U"],profiles=["explicit","virtual"];
const staticCases=[[],[],[0],[0],[0,0],[0,1],[0,0,0],[0,1,2]];
let staticCount=0,transCount=0,negativeCount=0;
function check(m,values,ids,mode,k,profile,incoming=false) {
  const o=observe(m),n=values.length,ref=Number(incoming),roles=k*n+ref;
  const raw=2*roles+(mode==="U"?Math.max(0,n-1):0);
  assert.deepEqual(o.values,values);
  assert.deepEqual(o.ids,k===3?ids:null);
  assert.deepEqual(o.ref,incoming?[["q","o0"]]:[]);
  assert.deepEqual(o.used,k===3?[...ids].sort():[]);
  assert.equal(o.roles.length,roles);assert.equal(new Set(o.roles).size,roles);
  assert.equal(o.raw.length,raw);assert.equal(new Set(o.raw).size,raw);
  assert.equal(o.atomCounts.Root,1);assert.equal(o.atomCounts.Owner,1);
  assert.equal(o.atomCounts.Value??0,new Set(values).size);
  assert.equal(o.atomCounts.Occ??0,k===3?n:0);
  assert.equal(o.atomCounts.Nat??0,mode==="I"?n:Number(n>0));
  assert.equal(o.atomCounts.Tag??0,(n?k:0)+ref+Number(mode==="U"&&n>1));
  assert.equal(o.atomCounts.Ref??0,ref);
  assert.equal(o.atoms.length,2+new Set(values).size+(k===3?n:0)+(mode==="I"?n:Number(n>0))+(n?k:0)+2*ref+Number(mode==="U"&&n>1));
  assert.equal(o.physical.length,profile==="explicit"?raw:0);
  assert.deepEqual(Object.keys(m).sort(),["header","members","used","refs","mode","k","profile",...(profile==="explicit"?["stored"]:[])].sort());
  assert.deepEqual(o.rows,{header:1,members:n,used:k===3?n:0,refs:ref,D:profile==="explicit"?raw:0});
  assert.equal(o.Pmat,1+n+(k===3?n:0)+ref+(profile==="explicit"?raw:0));
  assert.equal(o.totalU,"UNKNOWN");
  return o;
}
for(const [i,values] of staticCases.entries()) for(const mode of modes) for(const k of [2,3]) {
  const id="C"+String(i).padStart(2,"0"),ids=values.map((_,j)=>"o"+j);
  test("PJ-X2c "+id+" "+mode+" k"+k,()=>{
    const [e,v]=profiles.map(p=>{const m=encode(values,ids,mode,k,p);const o=check(m,values,ids,mode,k,p);staticCount++;console.log("PJ-X2c static "+JSON.stringify({id,mode,k,profile:p,observation:o}));return o;});
    for(const f of ["values","ids","ref","used","roles","raw","atoms"])assert.deepEqual(e[f],v[f]);
  });
}
const scenarios=[
  {id:"T01",initial:[0,1],steps:[{v:[2,1],o:["o0","o1"],d:1},{v:[1,2],o:["o1","o0"],d:2},{v:[1,0],o:["o1","o0"],d:1}]},
  {id:"T02",initial:[0,0],steps:[{v:[2,0],o:["o0","o1"],d:1},{v:[0,2],o:["o1","o0"],d:2},{v:[0,0],o:["o1","o0"],d:1}]},
  {id:"T03",initial:[0,0],steps:[{v:[0,0],o:["o1","o0"],d:2}]}
];
for(const s of scenarios)for(const mode of modes)test("PJ-X2c "+s.id+" "+mode,()=>{
  const results=profiles.map(profile=>{
    let values=[...s.initial],ids=["o0","o1"];
    let prev=check(encode(values,ids,mode,3,profile,true),values,ids,mode,3,profile,true);
    const initial=prev,ledger=[];
    for(const [i,expected] of s.steps.entries()){
      // Execute declared operations on source rows, not expected snapshots.
      if(s.id==="T03"||i===1){values.reverse();ids.reverse();}
      else values[ids.indexOf("o0")]=i===0?2:0;
      const next=check(encode(values,ids,mode,3,profile,true),expected.v,expected.o,mode,3,profile,true);
      const diffs={};
      for(const [field,count] of [["roles",expected.d],["raw",2*expected.d],["physical",profile==="explicit"?2*expected.d:0]]){
        const d=delta(prev,next,field);
        assert.equal(d.born.length,count);assert.equal(d.dead.length,count);assert.equal(d.net,0);diffs[field]=d;
      }
      const refTerm=o=>o.roles.filter(t=>JSON.parse(t)[1][1]==="ref");
      assert.deepEqual(refTerm(prev),refTerm(next));
      assert.deepEqual(next.used,prev.used);
      ledger.push({step:i+1,observation:next,diffs});transCount++;prev=next;
    }
    console.log("PJ-X2c transition "+JSON.stringify({id:s.id,mode,profile,initial,ledger}));return ledger;
  });
  for(let i=0;i<s.steps.length;i++)for(const f of ["values","ids","ref","used","roles","raw","atoms"])assert.deepEqual(results[0][i].observation[f],results[1][i].observation[f]);
});
for(const mode of modes){
  test("PJ-X2c N01 "+mode,()=>{
    const a=encode([0,1],["o0","o1"],mode,3,"explicit",true),b=encode([2,1],["o0","o1"],mode,3,"explicit",true);
    assert.ok(immutableBinding(a,"o0"));assert.ok(immutableBinding(b,"o0"));
    assert.notEqual(immutableBinding(a,"o0"),immutableBinding(b,"o0"));
    assert.deepEqual(observe(a).ids,observe(b).ids);negativeCount++;
  });
  test("PJ-X2c N02 "+mode,()=>{
    const a=observe(encode([0,0],["o0","o1"],mode,2,"explicit")),b=observe(encode([0,0],["o1","o0"],mode,2,"explicit"));
    const c=observe(encode([0,0],["o0","o1"],mode,3,"explicit")),d=observe(encode([0,0],["o1","o0"],mode,3,"explicit"));
    assert.deepEqual(a.raw,b.raw);assert.deepEqual(a.values,b.values);assert.notDeepEqual(c.ids,d.ids);negativeCount++;
  });
}
test("PJ-X2c frozen denominator",()=>{assert.equal(staticCount,64);assert.equal(transCount,28);assert.equal(negativeCount,4);console.log("PJ-X2c totals 64/64 static, 28/28 transitions, 4/4 negative");});
