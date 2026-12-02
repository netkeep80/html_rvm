import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { projectPlainJSON } from "../src/mo-json.js";
import { createPC2A1Session, executePC3S2, snapshotPC2A1Session } from "../research/pc2/a1-contextual-json.mjs";

const fixtures=JSON.parse(readFileSync(new URL("../research/pc3-s2/fixtures.json",import.meta.url),"utf8"));
for (const c of fixtures) test("PC3-S2 "+c.id,()=>{
  const session=createPC2A1Session(c.source,{registry:c.registry??{}});
  const before=snapshotPC2A1Session(session);
  const run=executePC3S2(session,{entry:"EXEC"});
  if (c.new!=="OK") {
    assert.equal(run.diagnostic,c.new);
    assert.equal(snapshotPC2A1Session(run.session),before);
    assert.deepEqual(run.committedTrace,[]);
    if(c.id==="B07") assert.ok(run.attemptedTrace.some(e=>e.op==="iterator-item"&&e.index===1));
    return;
  }
  assert.equal(run.diagnostic,null);
  assert.deepEqual(run.result,c.R);
  const mo=run.session.state.mo;
  assert.deepEqual(projectPlainJSON(mo,mo.relations.get("j1:source-root").target),c.source);
  const items=run.committedTrace.filter(e=>e.op==="iterator-item");
  assert.ok(items.length>0);
  assert.equal(new Set(items.map(e=>e.R)).size,items.length);
  for(const item of items) {
    assert.equal(item.R,item.S);
    assert.equal(run.session.state.frames.get(item.frame).roles.R,item.R);
    assert.ok(mo.used.P.has(item.R));
    assert.ok(!session.state.mo.used.P.has(item.R));
  }
  if(c.id==="N06"){
    const inner=items[1].R;
    assert.ok(run.committedTrace.filter(e=>e.op==="copy-rebind"&&e.action?.id===inner).length===2);
    assert.equal(projectPlainJSON(mo,mo.relations.get(inner).target),9);
  }
  if(c.id==="C07")assert.ok(!run.committedTrace.some(e=>e.op==="primitive-dispatch"&&e.name==="unregistered_s2_witness"));
});
