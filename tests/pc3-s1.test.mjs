import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { Key, Role, P, executeMOAtomically } from "../src/mo-core.js";
import { projectPlainJSON } from "../src/mo-json.js";
import { createPC2A1Session, executePC3S1, snapshotPC2A1Session } from "../research/pc2/a1-contextual-json.mjs";

const fixtures=JSON.parse(readFileSync(new URL("../research/pc3-s1/fixtures.json", import.meta.url),"utf8"));
const exec=s=>executePC3S1(s,{entry:"EXEC"});
const root=s=>s.state.mo.relations.get("j1:source-root").target;
const members=(s,owner)=>[...s.state.mo.relations].filter(([,r])=>r.owner.sort===owner.sort&&r.owner.id===owner.id&&["key","index"].includes(r.label.kind));
const find=(s,owner,key)=>members(s,owner).find(([,r])=>r.label.value===key);
const inject=(s,actions)=>{
  const t=executeMOAtomically(s.state.mo,actions);
  assert.equal(t.outcome.status,"OK");
  s.state={...s.state,mo:t.state};return s;
};
for(const c of fixtures)test("PC3-S1 "+c.id,()=>{
  const session=createPC2A1Session(c.source);
  const slot=find(session,root(session),"S");
  const owner=slot?.[1].target;
  const beforeMembers=owner?members(session,owner):[];
  if(c.id==="G04")inject(session,[{op:"createRelation",id:"witness:incoming",owner:root(session),label:Role("witness"),target:P(beforeMembers[0][0])}]);
  if(c.id==="B06a")inject(session,[{op:"createRelation",id:"witness:duplicate",owner,label:Key("a"),target:beforeMembers[0][1].target}]);
  if(c.id==="B06b")inject(session,[{op:"createRelation",id:"witness:unbound",owner,label:Key("b")}]);
  if(c.id==="B14")inject(session,[{op:"createRelation",id:"witness:alias",owner:root(session),label:Role("witness"),target:owner}]);
  const before=snapshotPC2A1Session(session);
  const run=exec(session);
  if(c.new!=="OK"){
    assert.equal(run.diagnostic,c.new);
    assert.equal(snapshotPC2A1Session(run.session),before);
    assert.deepEqual(run.committedTrace,[]);
    if(["B11","B12"].includes(c.id))assert.ok(!run.attemptedTrace.some(e=>e.op==="H-route"));
    return;
  }
  assert.equal(run.diagnostic,null);
  assert.deepEqual(run.result,c.R);
  const afterSlot=find(run.session,root(run.session),"S");
  assert.equal(afterSlot[0],slot[0]);
  assert.deepEqual(projectPlainJSON(run.session.state.mo,afterSlot[1].target),c.after);
  if(c.source.S!==null)assert.deepEqual(afterSlot[1].target,owner);
  for(const [id,r] of beforeMembers){
    const after=run.session.state.mo.relations.get(id);
    assert.ok(after&&after.bound);
    assert.deepEqual(after.owner,r.owner);assert.deepEqual(after.label,r.label);
  }
  const events=run.committedTrace.filter(e=>e.op==="pc3-materialize");
  const births=events.flatMap(e=>e.actions??[]).filter(a=>a.op==="createRelation");
  assert.equal(births.length,c.births);
  for(const a of births){
    assert.ok(!session.state.mo.used.P.has(a.id));
    assert.ok(run.session.state.mo.used.P.has(a.id));
    assert.ok(!session.state.mo.used.N.has(a.target.id));
    assert.ok(run.session.state.mo.used.N.has(a.target.id));
  }
  if(c.id==="G04")assert.deepEqual(run.session.state.mo.relations.get("witness:incoming"),session.state.mo.relations.get("witness:incoming"));
  if(c.id==="G09"){
    const selected=find(run.session,afterSlot[1].target,0)[1].target;
    const result=run.session.state.mo.relations.get(run.resultSlot.id).target;
    assert.notEqual(selected.id,result.id);
  }
  if(c.id==="G10")assert.equal(events.length,1);
});
