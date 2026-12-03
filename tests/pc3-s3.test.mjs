import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { cloneJSON, executeMO, Role, P } from "../src/mo-core.js";
import { projectPlainJSON } from "../src/mo-json.js";
import { createPC3S3Session, executePC3S3, snapshotPC2A1Session } from "../research/pc2/a1-contextual-json.mjs";

const fixtures=JSON.parse(readFileSync(new URL("../research/pc3-s3/fixtures.json",import.meta.url),"utf8"));
const find=(mo,owner,key)=>[...mo.relations].find(([id,p])=>p.owner.sort==="N"&&p.owner.id===owner.id&&p.label.value===key);
const members=(mo,owner)=>[...mo.relations].filter(([id,p])=>p.owner.sort==="N"&&p.owner.id===owner.id&&(p.label.kind==="key"||p.label.kind==="index"));
const arrayTags=(mo,owner,tags)=>members(mo,owner).sort((a,b)=>a[1].label.value-b[1].label.value).map(([id,p])=>tags.get(p.target.id));
for(const c of fixtures)test("PC3-S3 "+c.id,()=>{
  const session=createPC3S3Session(c.source,{rawSource:true,rawRegistry:c.rawRegistry??{}});
  const oldMO=session.state.mo;
  const oldS=find(oldMO,session.sourceRoot,"S")?.[1].target;
  const original=oldS?members(oldMO,oldS):[];
  if(c.injectReferenced){
    const [id]=find(oldMO,oldS,c.injectReferenced);
    const res=executeMO(oldMO,{op:"createRelation",id:"s3:witness",owner:session.sourceRoot,label:Role("witness"),target:P(id)});
    assert.equal(res.outcome.status,"OK");
    session.state={...session.state,mo:res.state};
  }
  const before=snapshotPC2A1Session(session);
  const run=executePC3S3(session,{entry:"EXEC"});
  if(c.new!=="OK"){
    assert.equal(run.diagnostic,c.new);
    assert.equal(snapshotPC2A1Session(run.session),before);
    assert.deepEqual(run.committedTrace,[]);
    return;
  }
  assert.equal(run.diagnostic,null);
  assert.deepEqual(run.result,c.R);
  const mo=run.session.state.mo,tags=run.session.numericTags;
  const rp=mo.relations.get(run.resultSlot.id).target,sp=find(mo,session.sourceRoot,"S")?.[1].target;
  const source=cloneJSON(JSON.parse(c.source));
  if(Object.hasOwn(c,"Safter"))source.S=c.Safter;
  assert.deepEqual(projectPlainJSON(mo,session.sourceRoot),source);
  // R0 normalizes -0; S3 preserves the bit in the numeric N metadata.
  for(const [id,tag] of session.numericTags)assert.equal(tags.get(id),tag);
  if(c.Rtag)assert.equal(tags.get(rp.id),c.Rtag);
  if(c.Stag)assert.equal(tags.get(sp.id),c.Stag);
  if(c.Rtags)assert.deepEqual(arrayTags(mo,rp,tags),c.Rtags);
  if(c.Stags)assert.deepEqual(arrayTags(mo,sp,tags),c.Stags);
  if(c.identity){
    assert.deepEqual(sp,oldS);
    for(const [id,p] of original){
      if(c.identity==="erase"&&p.label.value==="a"){
        assert.equal(mo.relations.has(id),false);assert.ok(mo.used.P.has(id));
      }else assert.deepEqual(mo.relations.get(id),p);
    }
    if(c.identity==="union"){
      assert.notEqual(rp.id,sp.id);
      const left=members(mo,sp),right=members(mo,rp);
      assert.ok(left.every(([id,p])=>right.every(([other,q])=>id!==other&&p.target.id!==q.target.id)));
    }
  }
});
