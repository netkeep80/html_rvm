// Full pinned registry, actual runtime load; never print corpus content or traces.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {cloneJSON,N,Key,Index} from "../../src/mo-core.js";
import {projectPlainJSONIndexed} from "../../src/mo-json.js";
import {validateE1State} from "../pc1/e1-witness.mjs";
import {source,original,replacement,expectedCold,expectedWarm,event,createSession,runIndexed,failureInput,slotFromRun,verifyEffects,verifyNoReload,localCounts,admissionCounts,runControl} from "./driver.mjs";

const N_COUNT=341743,P_COUNT=341742;
const ms=t=>Math.round(t);
const rss=()=>process.resourceUsage().maxRSS;
const gc=()=>{if(global.gc)global.gc();};
function digest(s){
  const h=createHash("sha256");
  const add=v=>h.update(JSON.stringify(v)+"\\n");
  const entries=(name,collection)=>{
    add(name);add(collection.size);for(const v of collection)add(v);
  };
  const m=s.state.mo;
  for(const [name,map] of [["nodes",m.nodes],["relations",m.relations],["usedN",m.used.N],["usedP",m.used.P],["frames",s.state.frames],["usedFrames",s.state.usedFrames],
    ["registry",s.registry],["namespace",s.namespace],["numericTags",s.numericTags],["registryTags",s.registryTags]])entries(name,map);
  add(m.roots);add(s.sourceRoot);add(s.allocator);add(s.host);
  return h.digest("hex");
}
function checkProjection(s,raw,expected,slot){
  validateE1State(s.state);
  const mo=s.state.mo,root=mo.relations.get(s.namespace.get("#")).target;
  assert.deepEqual(projectPlainJSONIndexed(mo,root),expected);
  assert.deepEqual(projectPlainJSONIndexed(mo,s.sourceRoot),source);
  assert.deepEqual(s.registry.get("#"),raw);
  assert.equal(mo.nodes.get(mo.relations.get(slot).target.id).payload,replacement);
  assert.equal(s.numericTags.get(mo.relations.get(slot).target.id),"float");
  assert.equal(mo.used.N.size,mo.nodes.size);assert.equal(mo.used.P.size,mo.relations.size);
  return root;
}
function verifyImported(run,raw,slot,root){
  const {session}=run,m=session.state.mo;
  const loads=event(run.committedTrace,"host-load:#:embed");
  assert.equal(loads.length,1);assert.equal(loads[0].status,"OK");
  const actions=loads[0].actions;
  assert.equal(actions.length,N_COUNT+P_COUNT);
  let i=0,n=0,p=0,numeric=0,changed=0;
  const tags=new Map(session.registryTags.get("#"));
  // Independently traverse the parsed corpus, matching every action and every
  // imported live record. The sole intentional P binding change is identified
  // by its typed structural path, not by a post-hoc search for a value.
  function visit(value,path=[]){
    const a=actions[i++],kind=value===null?"null":Array.isArray(value)?"array":typeof value;
    const payload=kind==="array"||kind==="object"?null:value;
    assert.equal(a.op,"createNode");assert.equal(a.kind,kind);
    assert.equal(a.id,"pc2:N:"+(++n+1));assert.deepEqual(a.payload??null,payload);
    assert.deepEqual(m.nodes.get(a.id),{kind,payload});assert.ok(m.used.N.has(a.id));
    if(kind==="number"){
      numeric++;const tag=tags.get(JSON.stringify(path));assert.ok(tag);
      assert.equal(session.numericTags.get(a.id),tag);
    }
    const owner=N(a.id);
    const child=(k,label)=>{
      const target=visit(value[k],[...path,k]),b=actions[i++];
      assert.equal(b.op,"createRelation");assert.equal(b.id,"pc2:P:"+(++p+1));
      assert.deepEqual(b.owner,owner);assert.deepEqual(b.label,label);assert.deepEqual(b.target,target);
      const change=path.length===1&&path[0]==="FullReportColumnsArray"&&k===0;
      const r=m.relations.get(b.id);
      if(change){changed++;assert.equal(b.id,slot);assert.notDeepEqual(r.target,target);}
      assert.deepEqual(r,{owner,label,bound:true,target:change?r.target:target});assert.ok(m.used.P.has(b.id));
    };
    if(kind==="array")for(let k=0;k<value.length;k++)child(k,Index(k));
    else if(kind==="object")for(const k of Object.keys(value).sort())child(k,Key(k));
    return owner;
  }
  assert.deepEqual(visit(raw),root);assert.equal(i,actions.length);
  assert.equal(n,N_COUNT);assert.equal(p,P_COUNT);assert.equal(changed,1);assert.equal(numeric,tags.size);
  return {N:n,P:p,numeric,actions:actions.length,changed};
}
// Restore the original locality gate; count certificate preparation and
// maintenance separately so moving work to entry is not hidden.
function verifyMeasuredCounts(actual,control,admission,controlAdmission,phase){
  assert.deepEqual(actual,control);
  assert.deepEqual(admission.hot,controlAdmission.hot);
  assert.ok(admission.seed.nodes>=N_COUNT);
  assert.ok(admission.seed.edges>=P_COUNT);
  assert.ok(admission.hot.nodes<1000&&admission.hot.edges<1000);
  console.log("S5B2c "+phase+" LOCALITY EXACT",JSON.stringify({actual,admission,controlAdmission}));
  return {originalLocality:true,accountingExact:true,admissionLocality:true};
}
function verifyWarm(before,after,slot){
  const a=before.state.mo,b=after.state.mo;
  for(const [id,n] of a.nodes){assert.deepEqual(b.nodes.get(id),n);assert.ok(b.used.N.has(id));}
  let changed=0;
  for(const [id,p] of a.relations){
    const q=b.relations.get(id);assert.ok(b.used.P.has(id));
    if(id===slot){changed++;assert.notDeepEqual(q.target,p.target);assert.deepEqual(q,{...p,target:q.target});}
    else assert.deepEqual(q,p);
  }
  assert.equal(changed,1);
  for(const id of a.used.N)assert.ok(b.used.N.has(id));
  for(const id of a.used.P)assert.ok(b.used.P.has(id));
  for(const [id,tag] of before.numericTags)assert.equal(after.numericTags.get(id),tag);
  for(const [id,f] of before.state.frames)assert.deepEqual(after.state.frames.get(id),f);
  for(const id of before.state.usedFrames)assert.ok(after.state.usedFrames.has(id));
  assert.deepEqual(after.registry,before.registry);assert.deepEqual(after.registryTags,before.registryTags);
  assert.deepEqual(after.namespace,before.namespace);assert.deepEqual(after.host,before.host);
  return {preexistingN:a.nodes.size,preexistingP:a.relations.size,changedP:changed};
}

let phase="P01";
try{
  const control=runControl();console.log("S5B2c P01 EXACT",JSON.stringify(control));gc();
  phase="P02 admission";
  const start=performance.now(),rawText=readFileSync(process.argv[2],"utf8");
  const raw=cloneJSON(JSON.parse(rawText));
  assert.equal(raw.FullReportColumnsArray.length,28);assert.equal(raw.FullReportColumnsArray[0],original);
  assert.equal(raw.eq_entity_name,"=");
  const expected=cloneJSON(raw);expected.FullReportColumnsArray[0]=replacement;
  let input=createSession(rawText);const admitted=performance.now();
  const inputHash=digest(input);gc();
  phase="P02 cold execution";
  const t=performance.now();let cold=runIndexed(input);const executed=performance.now(),coldRSS=rss();
  assert.equal(cold.diagnostic,null);
  phase="P02 cold verification";
  const slot=slotFromRun(cold);verifyEffects(cold,expectedCold,slot);
  const root=checkProjection(cold.session,raw,expected,slot);
  const imported=verifyImported(cold,raw,slot,root);
  assert.equal(digest(input),inputHash);
  assert.equal(event(cold.committedTrace,"host.load").filter(e=>e.name==="#"&&e.status==="OK").length,1);
  const traceBytes=Buffer.byteLength(JSON.stringify(cold.attemptedTrace));
  const coldAdmission=admissionCounts(cold);
  // One cold certificate construction of the loaded tree, not two full
  // projections. Nonstructural runtime records add bounded overhead.
  assert.ok(coldAdmission.hot.edges<=P_COUNT+2000);
  assert.ok(coldAdmission.hot.nodes<=N_COUNT+2000);
  console.log("S5B2c P02 COLD EXACT",JSON.stringify({imported,sessionN:cold.session.state.mo.nodes.size,sessionP:cold.session.state.mo.relations.size,
    setupMs:ms(admitted-start),executionMs:ms(executed-t),observationMs:ms(performance.now()-executed),
    traceBytes,traceEvents:cold.attemptedTrace.length,executionPeakRSSKiB:coldRSS,maxRSSKiB:rss(),
    accounting:cold.backendAccounting,admission:coldAdmission,fuel:event(cold.committedTrace,"execution-accounting")[0],referenceFull:"NOT_RUN"}));
  const warmInput=cold.session;cold=null;input=null;gc();
  phase="P03 warm execution";
  const warmHash=digest(warmInput);gc();
  const wstart=performance.now();let warm=runIndexed(warmInput);const wend=performance.now(),warmRSS=rss();
  phase="P03 warm effects";
  verifyEffects(warm,expectedWarm,slot);verifyNoReload(warm);
  phase="P03 warm projection";
  checkProjection(warm.session,raw,expected,slot);
  phase="P03 warm preservation";
  const preserved=verifyWarm(warmInput,warm.session,slot);
  phase="P03 warm input digest";
  assert.equal(digest(warmInput),warmHash);
  phase="P03 warm local counts";
  const warmCounts=localCounts(warm);
  console.log("S5B2c P03 measured counts",JSON.stringify(warmCounts));
  const warmAdmission=admissionCounts(warm);
  const warmCost=verifyMeasuredCounts(warmCounts,control.warm,warmAdmission,control.warmAdmission,"P03");
  console.log("S5B2c P03 WARM EXACT",JSON.stringify({preserved,executionMs:ms(wend-wstart),observationMs:ms(performance.now()-wend),
    executionPeakRSSKiB:warmRSS,maxRSSKiB:rss(),traceBytes:Buffer.byteLength(JSON.stringify(warm.attemptedTrace)),
    traceEvents:warm.attemptedTrace.length,localCounts:warmCounts,cost:warmCost,localCountsMatchControl:true,admission:warmAdmission,referenceFull:"NOT_RUN"}));
  warm=null;gc();
  phase="P04 late rollback";
  const fail=failureInput(warmInput),before=digest(fail);gc();
  const fstart=performance.now(),rejected=runIndexed(fail),fend=performance.now(),failRSS=rss();
  phase="P04 rollback verification";
  verifyEffects(rejected,null,slot);verifyNoReload(rejected);assert.strictEqual(rejected.session,fail);
  assert.equal(digest(rejected.session),before);assert.equal(digest(warmInput),warmHash);
  phase="P04 rollback local counts";
  const rollbackCounts=localCounts(rejected);console.log("S5B2c P04 measured counts",JSON.stringify(rollbackCounts));const rollbackAdmission=admissionCounts(rejected);
  const rollbackCost=verifyMeasuredCounts(rollbackCounts,control.rollback,rollbackAdmission,control.rollbackAdmission,"P04");
  console.log("S5B2c P04 ROLLBACK EXACT",JSON.stringify({diagnostic:rejected.diagnostic,committedEvents:0,
    executionMs:ms(fend-fstart),observationMs:ms(performance.now()-fend),executionPeakRSSKiB:failRSS,maxRSSKiB:rss(),
    traceBytes:Buffer.byteLength(JSON.stringify(rejected.attemptedTrace)),traceEvents:rejected.attemptedTrace.length,
    localCounts:rollbackCounts,cost:rollbackCost,localCountsMatchControl:true,admission:rollbackAdmission,referenceFull:"NOT_RUN"}));
  console.log("S5B2c P05 ACCOUNTING AND LOCALITY EXACT",JSON.stringify({node:process.version,maxRSSKiB:rss(),fullReference:"NOT_RUN",
    historicalProgramExecution:"NOT_RUN",tracePolicy:"FULL",resourceLimits:"UNCHANGED",locality:"EXACT_SCOPED",S5C:"HOLD_AUTHOR_ACCEPTANCE"}));
}catch(e){
  console.error("S5B2c FAILED",JSON.stringify({phase,diagnostic:e?.diagnostic??e?.code??e?.name??"UNKNOWN"}));
  // A sanitized assertion location is sufficient; never log raw values.
  if(e?.stack)console.error(String(e.stack).split("\n").filter(l=>l.trim().startsWith("at ")).slice(0,4).join("\n"));
  process.exitCode=1;
}
