import test from "node:test";
import assert from "node:assert/strict";
import {Worker} from "node:worker_threads";
import {runDeadlineWorker} from "../research/pc3-s5c1/deadline.mjs";
import {MemoryDocumentProvider} from "../src/memory-document-provider.js";
import {portError} from "../src/document-port-error.js";
import {openDocumentSession,createUnifiedSession,examples,mathematicalExample,sourceRanges,sourceIdentityAt,rangesForIdentity,readDocumentDraft,readLocalJSON,networkPresentation,sourceOccurrenceInfo,occurrenceIdentity,incomingAttachments,createImportCoordinator} from "../site/unified-session.js";
import {stepNaturalJSON,executeNaturalJSON,subjectivateNaturalJSON,inspectNaturalEntity} from "../research/pc1/j1-natural-json.mjs";
import {serializeE1State,deserializeE1State,frameRoleSlot} from "../research/pc1/e1-witness.mjs";
const env={version:"01.77",meta:{engine:"test"}};
const historicalWhere={$obj:[null,2,false,"4",{}],$rel:"where",$sub:{$obj:{$ref:"$obj"},$rel:"is_string"}};
test("unified real steps yield before later predicates, same final state as Run",()=>{
 const p=subjectivateNaturalJSON(historicalWhere);
 const g=stepNaturalJSON(p,env);
 let n=g.next();assert.equal(n.done,false);assert.equal(n.value.event.iteration,0);
 assert.equal(n.value.program.state.frames.size,2);
 const events=[];
 while(!n.done){events.push(n.value.event);n=g.next()}
 const run=executeNaturalJSON(p,env);
 assert.deepEqual(events,run.events);assert.deepEqual(n.value.result,["4"]);
 assert.equal(serializeE1State(n.value.program.state),serializeE1State(run.program.state));
 assert.deepEqual(n.value.resultEndpoint,run.resultEndpoint);
 const frames=events.filter(x=>x.iteration!==null).map(x=>x.frame);
 assert.equal(new Set(frames).size,5);
 const slots=frames.map(f=>frameRoleSlot(run.program.state,f,"R").id);
 assert.equal(new Set(slots).size,5);
 frames.forEach((f,i)=>assert.equal(frameRoleSlot(run.program.state,f,"S").id,slots[i]));
});
test("late failure discards tentative branch",()=>{
 const p=subjectivateNaturalJSON({"$rel/a":"rmvm/version","$rel/z":"unknown"});
 const g=stepNaturalJSON(p,env);assert.equal(g.next().done,false);
 const n=g.next();assert.equal(n.done,true);assert.equal(n.value.mode,"REJECT");
 assert.equal(n.value.program,p);assert.deepEqual(n.value.events,[]);
});
test("C2 invalid draft, worker reset, reflection and state-only replay",async()=>{
 const s=createUnifiedSession(),start=s.lossless();
 s.edit("{");assert.equal(s.apply(),false);assert.equal(s.lossless(),start);
 s.discard();const pending=s.run();assert.equal(s.running,true);s.reset();
 assert.equal(await pending,null);assert.equal(s.branch,null);assert.equal(s.lossless(),start);assert.equal(s.history.length,0);
 assert.deepEqual((await s.run()).result,["4"]);
 const e=s.reflect(["$sub"],"R","is_null");
 assert.ok(s.applied.state.mo.relations.has(e.sourceSlot.id));
 assert.deepEqual((await s.run()).result,[null]);
 const imported=createUnifiedSession();assert.equal(imported.importExact(s.lossless()),true);
 assert.deepEqual((await imported.run()).result,[null]);
});

test("source key and payload identities, escaped keys, repeated shared paths",()=>{
 const text='{"a":1,"b":2,"x\\u002fy":3}';
 const s=createUnifiedSession(text);
 const a=sourceIdentityAt(s.applied,text,text.indexOf('"a"'));
 const n=sourceIdentityAt(s.applied,text,text.indexOf("1"));
 assert.equal(a.sort,"P");assert.equal(n.sort,"N");
 const b=sourceIdentityAt(s.applied,text,text.indexOf('"b"'));
 assert.equal(s.endpoint(b.id,"E",n).outcome.status,"OK");
 assert.equal(rangesForIdentity(s.applied,s.appliedText,n).length,2);
 assert.deepEqual(JSON.parse(s.appliedText),{a:1,b:1,"x/y":3});
 assert.equal(sourceRanges(text).at(-1).path[0],"x/y");
 s.edit('{"a":1,"a":2}');assert.equal(s.apply(),false);
});
test("relation-to-relation editing, cycles, layout orthogonality, exact import",()=>{
 const s=createUnifiedSession(null,{model:mathematicalExample("ent_abc")});
 assert.equal(s.executable,false);assert.equal(s.applied.state.mo.relations.get("r2").owner.id,"s1");
 const exact=s.lossless();s.layout.set("P:r2",{x:10,y:20});assert.equal(s.lossless(),exact);
 assert.equal(s.endpoint("r2","E",{sort:"P",id:"r2"}).outcome.status,"OK");
 assert.equal(s.applied.state.mo.relations.get("r2").target.id,"r2");
 assert.equal(s.appliedText,null);
 const before=s.lossless();assert.equal(s.endpoint("r2","B",{sort:"P",id:"absent"}).outcome.status,"REJECT");assert.equal(s.lossless(),before);
 const other=createUnifiedSession();assert.equal(other.importExact(before),true);assert.equal(other.lossless(),before);
 const c=mathematicalExample("sharing + cycles").state.mo;
 assert.equal(c.relations.get("self").target.id,"self");
 assert.equal(c.relations.get("shared").owner.id,"mutual");
 assert.equal(c.relations.get("mutual").target.id,"shared");
 assert.deepEqual(c.relations.get("s1"),c.relations.get("s2"));
});
test("C2 where copies payload; old source and run survive reflective edit",async()=>{
 const s=createUnifiedSession(),run=await s.run();
 const src=sourceIdentityAt(s.applied,s.appliedText,s.appliedText.indexOf('"4"'));
 const item=[...run.program.state.mo.relations.values()].find(r=>r.owner.id===run.resultEndpoint.id&&r.label.value===0);
 assert.notDeepEqual(item.target,src);assert.deepEqual(run.result,["4"]);
 s.reflect(["$sub"],"R","is_null");assert.deepEqual(s.runs[0].result,["4"]);
 assert.deepEqual((await s.run()).result,[null]);
});

test("actual R0/E1 traces partition by steps, and REJECT commits none",()=>{
 const p=subjectivateNaturalJSON(historicalWhere);
 const g=stepNaturalJSON(p,env), trace=[];let n=g.next();
 assert.ok(n.value.trace.some(t=>t.kind==="E1.createFrame"));
 assert.ok(n.value.trace.some(t=>t.kind==="E1.Q"));
 while(!n.done){trace.push(...n.value.trace);n=g.next()}
 assert.deepEqual(n.value.trace,trace);
 assert.deepEqual(executeNaturalJSON(p,env).trace,trace);
 assert.equal(Object.getOwnPropertySymbols(n.value.program).length,0);
 assert.deepEqual(executeNaturalJSON(subjectivateNaturalJSON({"$rel/a":"rmvm/version","$rel/z":"unknown"}),env).trace,[]);
 assert.deepEqual(executeNaturalJSON(subjectivateNaturalJSON({a:1}),env).trace,[]);
});

test("create duplet, delete reject, no resurrection and ordered history",()=>{
 const s=createUnifiedSession(null,{model:mathematicalExample("ent_abc")});
 const a=s.createAtom("d"),r=s.createRelation({sort:"P",id:"r2"},a.identity);
 assert.equal(r.transition.outcome.status,"OK");
 assert.equal(s.applied.state.mo.relations.get(r.identity.id).owner.id,"r2");
 const before=s.lossless();assert.equal(s.remove(a.identity).outcome.status,"REJECT");
 assert.equal(s.lossless(),before);assert.equal(s.history.length,2);assert.equal(s.lastReject.kind,"edit");
 assert.equal(s.remove(r.identity).outcome.status,"OK");assert.equal(s.remove(a.identity).outcome.status,"OK");
 assert.notEqual(s.createAtom("d").identity.id,a.identity.id);
});
test("advanced atomic rollback and root guard",()=>{
 const s=createUnifiedSession(),before=s.lossless();
 const t=s.atomic([{op:"createNode",id:"temporary",kind:"null",payload:null},{op:"deleteNode",id:"absent"}]);
 assert.equal(t.outcome.status,"REJECT");assert.equal(s.lossless(),before);assert.equal(s.history.length,0);
 assert.throws(()=>s.atomic([{op:"deleteRelation",id:"j1:source-root"}]));assert.equal(s.lossless(),before);
});
test("read-only DocumentPort import is detached, explicit draft only",async()=>{
 const original={a:1};let reads=0,writes=0;
 const reader={async read(){reads++;return original},async commit(){writes++;throw Error("writer forbidden")}};
 const text=await readDocumentDraft(reader,{},"source");
 const s=createUnifiedSession(),before=s.lossless();
 s.stageDocument(text);assert.equal(s.dirty,true);assert.equal(s.lossless(),before);
 assert.equal(s.apply(),true);s.createAtom(3);assert.equal(original.a,1);assert.equal(reads,1);assert.equal(writes,0);
 assert.deepEqual(JSON.parse(await readLocalJSON('{"b":2}')),{b:2});
});

test("projection remains marked partial after structural edit and exact import",()=>{
 const s=createUnifiedSession('{"a":1}');
 assert.equal(s.projectionPartial,false);
 s.createAtom(2);assert.equal(s.projectionPartial,true);
 assert.deepEqual(JSON.parse(s.exportSource()),{a:1});
 const other=createUnifiedSession();assert.equal(other.importExact(s.lossless()),true);
 assert.equal(other.projectionPartial,true);
});

test("focused network is finite, endpoint-closed, and all identities remain available",async()=>{
 const s=createUnifiedSession(),run=await s.run(),state=run.program.state;
 const event=run.trace.find(e=>e.op==="V-enter"),frame=state.frames.get(run.hostFrame),before=serializeE1State(state);
 const focus=networkPresentation(run.program,{applied:s.applied,roles:frame.roles,resultEndpoint:run.resultEndpoint,sourceController:event.sourceController});
 const all=networkPresentation(run.program,{all:true});
 assert.equal(all.records.length,state.mo.nodes.size+state.mo.relations.size);
 assert.ok(focus.records.length<all.records.length);
 const keys=new Set(focus.records.map(e=>e.sort+":"+e.id));
 for(const e of focus.records.filter(x=>x.sort==="P"))for(const target of [e.r.owner,e.r.target])if(target)assert.ok(keys.has(target.sort+":"+target.id));
 assert.equal(focus.positions.size,focus.records.length);
 assert.equal(serializeE1State(state),before);
 const cycles=mathematicalExample("sharing + cycles");
 assert.equal(networkPresentation(cycles).records.length,cycles.state.mo.nodes.size+cycles.state.mo.relations.size);
});

test("distinct shared JSON member relations never occupy identical layout positions",()=>{
 const s=createUnifiedSession('{"a":1,"b":2}');
 const a=sourceIdentityAt(s.applied,s.appliedText,s.appliedText.indexOf("1"));
 const b=sourceIdentityAt(s.applied,s.appliedText,s.appliedText.indexOf('"b"'));
 s.endpoint(b.id,"E",a);
 const v=networkPresentation(s.applied,{all:true});
 const members=v.records.filter(e=>e.sort==="P"&&e.r.owner.id===s.applied.state.mo.roots[0].id&&e.r.label.kind==="key");
 assert.equal(members.length,2);
 const positions=members.map(e=>JSON.stringify(v.positions.get("P:"+e.id)));
 assert.equal(new Set(positions).size,2);
});

test("P2-01: bounded source occurrences report truncation; typed result relation navigation",()=>{
 const s=createUnifiedSession(JSON.stringify(Array.from({length:257},(_,i)=>i)));
 const root=s.applied.state.mo.roots[0],members=[...s.applied.state.mo.relations].filter(([,r])=>r.owner.id===root.id&&r.label.kind==="index");
 const n=members[0][1].target;
 assert.equal(s.atomic(members.slice(1).map(([id])=>({op:"rebindRelation",id,target:n}))).outcome.status,"OK");
 const info=sourceOccurrenceInfo(s.applied,s.appliedText,n);
 assert.equal(info.ranges.length,256);assert.equal(info.truncated,true);
 const p={sort:"P",id:members[0][0]};
 assert.deepEqual(occurrenceIdentity(s.applied,root,[0],p),p);
 assert.deepEqual(occurrenceIdentity(s.applied,root,[0],n),n);
 assert.equal(occurrenceIdentity(s.applied,root,[1],p),null);
 assert.equal(incomingAttachments(s.applied,n).length,257);
});
test("P2-01: visit budget is explicitly reported even with zero matching paths",()=>{
 let value=0;for(let i=0;i<13;i++)value=[value,null];
 const s=createUnifiedSession(JSON.stringify(value));
 const actions=[];for(const [id,node] of s.applied.state.mo.nodes)if(node.kind==="array"){
  const members=[...s.applied.state.mo.relations].filter(([,r])=>r.owner.id===id&&r.label.kind==="index").sort((a,b)=>a[1].label.value-b[1].label.value);
  actions.push({op:"rebindRelation",id:members[1][0],target:members[0][1].target});
 }
 assert.equal(s.atomic(actions).outcome.status,"OK");
 const info=sourceOccurrenceInfo(s.applied,s.appliedText,{sort:"P",id:"absent"});
 assert.equal(info.truncated,true);assert.equal(info.ranges.length,0);
});
test("C2 historical receipt owns exact source and actual controller occurrences",async()=>{
 const s=createUnifiedSession(),first=await s.run();
 const e=s.reflect(["$sub"],"R","is_null"),second=await s.run();
 for(const run of [first,second]){
  const event=run.trace.find(x=>x.op==="V-enter"&&x.sourceController===e.sourceSlot.id);
  assert.ok(event);assert.ok(sourceOccurrenceInfo(run.sourceProgram,run.sourceText,{sort:"P",id:event.sourceController}).ranges.length);
 }
 assert.equal(JSON.parse(first.sourceText).$sub.$rel,"is_string");
 assert.equal(JSON.parse(second.sourceText).$sub.$rel,"is_null");
 assert.deepEqual(first.result,["4"]);assert.deepEqual(second.result,[null]);assert.equal(s.history.length,3);
});

test("P2-03: latest import wins in both completion orders, cancellation and read failure",async()=>{
 const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
 for(const reverse of [false,true]){
  const c=createImportCoordinator(),a=deferred(),b=deferred(),log=[];
  const x=c.request(()=>a.promise,v=>log.push(v),e=>log.push(e.message));
  const y=c.request(()=>b.promise,v=>log.push(v),e=>log.push(e.message));
  if(reverse){b.resolve("B");await y;a.resolve("A")}else{a.resolve("A");await x;b.resolve("B")}
  assert.equal(await x,"STALE");assert.equal(await y,"COMMITTED");assert.deepEqual(log,["B"]);
 }
 const c=createImportCoordinator(),a=deferred(),log=[];
 const x=c.request(()=>a.promise,v=>log.push(v),e=>log.push(e.message));c.cancel();a.reject(Error("old"));assert.equal(await x,"STALE");
 assert.equal(await c.request(()=>Promise.reject(Error("read failed")),v=>log.push(v),e=>log.push(e.message)),"REJECT");
 assert.deepEqual(log,["read failed"]);
});


test("C2 Studio real live branch, adoption, identity preservation and repeat",async()=>{
 const s=createUnifiedSession(examples["C2 filter / patch / filter"]);
 const before=s.lossless(),first=(await s.run());assert.deepEqual(first.result,[null]);assert.equal(s.lossless(),before);
 const exits=first.trace.filter(e=>e.op==="iterator-exit");assert.deepEqual(exits.map(e=>e.result),[["4"],[null]]);
 const inv=first.trace.filter(e=>e.op==="exec-address"&&e.address==="$ent/filter");assert.equal(inv.length,2);assert.equal(inv[0].slot,inv[1].slot);
 s.adopt();assert.equal(JSON.parse(s.appliedText).filter.$sub.$rel,"is_null");assert.ok(s.sessionSnapshot);
 assert.equal(s.applied.state,first.program.state);
 const second=(await s.run());assert.deepEqual(second.trace.filter(e=>e.op==="iterator-exit").map(e=>e.result),[[null],[null]]);
 assert.equal(second.trace.find(e=>e.op==="exec-address"&&e.address==="$ent/filter").slot,inv[0].slot);
 assert.notEqual(second.hostFrame,first.hostFrame);s.reset();assert.equal(s.applied.state,first.program.state);
});
test("C2 Studio historical fragment, COPY ALIAS VIEW and attempted trace",async()=>{
 const fragment=createUnifiedSession(examples["C2 PrepareFullReport fragment"],{registry:{"#":{eq_entity_name:"="}}});
 assert.deepEqual((await fragment.run()).result,["$$obj/FileName","$$obj/param11/meas_count"]);
 for(const [name,result] of [["C2 COPY",{result:{x:1}}],["C2 ALIAS",{result:{x:9}}],["C2 VIEW",{out:42}]]){
  const s=createUnifiedSession(examples[name]);assert.deepEqual((await s.run()).result,result);
 }
 const s=createUnifiedSession(examples["C2 rollback"]),before=s.lossless();
 assert.equal((await s.run()),null);assert.equal(s.lossless(),before);assert.equal(s.lastReject.diagnostic,"ITERATOR_FOREIGN_WRITE");assert.ok(s.lastReject.attemptedTrace.length);assert.equal(s.history.length,0);
});
test("C2 explicit and bare invocation are actual equivalent admitted examples",async()=>{
 const a=await createUnifiedSession(examples["C2 filter / patch / filter"]).run();
 const b=await createUnifiedSession(examples["C2 explicit references"]).run();
 assert.deepEqual(a.result,b.result);
 assert.deepEqual(a.trace.filter(e=>e.op==="iterator-exit").map(e=>e.result),b.trace.filter(e=>e.op==="iterator-exit").map(e=>e.result));
});

test("C2 Studio adoption carries host registry and allocator, reset and rejection are isolated",async()=>{
 const s=createUnifiedSession('{"$obj":{"v":7},"$rel":"add_entity"}');
 const a=(await s.run());assert.equal(a.result,"pc2-ent-1");
 s.adopt();const snapshot=s.sessionSnapshot;assert.ok(snapshot.includes("pc2-ent-1"));
 const b=(await s.run());assert.equal(b.result,"pc2-ent-2");s.reset();assert.equal(s.sessionSnapshot,snapshot);
 assert.equal((await s.run()).result,"pc2-ent-2");s.reset();
 s.edit('{"$obj":{"v":7},"$rel":"add_entity"}');assert.equal(s.apply(),true);assert.ok(s.sessionSnapshot);assert.equal((await s.run()).result,"pc2-ent-1");
});

async function cachedFragment(){
 const s=createUnifiedSession(examples["C2 PrepareFullReport fragment"],{registry:{"#":{eq_entity_name:"=",note:1}}});
 const run=(await s.run());assert.ok(run);s.adopt();
 const id=run.program.namespace.get("#");assert.ok(id);
 return {s,id,slot:s.applied.state.mo.relations.get(id)};
}
test("C2 Studio cache root deletion, unbinding, redirection, owner and label edits are atomic rejects",async()=>{
 const {s,id,slot}=await cachedFragment();
 const before=s.sessionSnapshot,program=s.applied,source=s.appliedText,history=s.history,edits=s.edits,runs=s.runs;
 const root=s.applied.state.mo.roots[0];
 for(const edit of [
  ()=>s.remove({sort:"P",id}),
  ()=>s.atomic([{op:"rebindRelation",id,target:null}]),
  ()=>s.endpoint(id,"E",root),
  ()=>s.endpoint(id,"B",slot.target),
  ()=>s.atomic([{op:"relabelRelation",id,label:{kind:"role",value:"other"}}]),
  ()=>s.atomic([{op:"createNode",id:"test:rejected",kind:"number",payload:7},{op:"deleteRelation",id}])
 ]){
  const t=edit();assert.equal(t.outcome.status,"REJECT");assert.equal(t.outcome.diagnostic,"PC2_CACHE_SLOT_PROTECTED");assert.equal(t.outcome.semanticChange,false);assert.deepEqual(t.trace,[]);
  assert.equal(t.state,program.state.mo);assert.equal(s.applied,program);assert.equal(s.sessionSnapshot,before);assert.equal(s.appliedText,source);assert.equal(s.draft,source);
  assert.deepEqual(s.history,history);assert.deepEqual(s.edits,edits);assert.deepEqual(s.runs,runs);
 }
 const again=(await s.run());assert.ok(again);assert.deepEqual(again.result,["$$obj/FileName","$$obj/param11/meas_count"]);
 assert.ok(again.trace.some(e=>e.op==="host.cache-hit"&&e.name==="#"&&e.slot===id));assert.ok(!again.trace.some(e=>e.op==="host.load"&&e.name==="#"));
});
test("C2 Studio legal cache descendant edit preserves bindings and host structures",async()=>{
 const {s,id,slot}=await cachedFragment();
 const before=JSON.parse(s.sessionSnapshot);
 const member=[...s.applied.state.mo.relations.values()].find(r=>r.owner.id===slot.target.id&&r.owner.sort===slot.target.sort&&r.label.kind==="key"&&r.label.value==="note");
 assert.ok(member);const t=s.atomic([{op:"setNode",id:member.target.id,kind:"number",payload:2}]);assert.equal(t.outcome.status,"OK");
 const after=JSON.parse(s.sessionSnapshot);
 for(const k of ["registry","namespace","sourceRoot","allocator","host"])assert.deepEqual(after[k],before[k]);
 assert.equal(s.applied.state.mo.nodes.get(member.target.id).payload,2);
 const again=(await s.run());assert.ok(again);assert.ok(again.trace.some(e=>e.op==="host.cache-hit"&&e.slot===id));assert.equal(again.program.state.mo.nodes.get(member.target.id).payload,2);
});
test("C2 Studio adopted source reflection remains executable and retains source controller identity",async()=>{
 const s=createUnifiedSession(examples["C2 filter / patch / filter"]);(await s.run());s.adopt();
 const before=JSON.parse(s.sessionSnapshot);
 const e=s.reflect(["filter","$sub"],"R","is_string");
 const after=JSON.parse(s.sessionSnapshot);
 for(const k of ["registry","namespace","sourceRoot","allocator","host"])assert.deepEqual(after[k],before[k]);
 assert.equal(JSON.parse(s.appliedText).filter.$sub.$rel,"is_string");
 const run=(await s.run());assert.ok(run);assert.deepEqual(run.trace.filter(e=>e.op==="iterator-exit").map(e=>e.result),[["4"],[null]]);
 assert.ok(run.program.state.mo.relations.has(e.sourceSlot.id));
});

test("I1-C01 one raw C2 session preserves N/P and M across graph edit, Run and adoption",async()=>{
 const raw='{"a":7.0,"b":2,"$objref":"$ent/a","$rel":"="}';
 const s=createUnifiedSession(raw),a=sourceIdentityAt(s.applied,raw,raw.indexOf("7.0")),b=sourceIdentityAt(s.applied,raw,raw.indexOf('"b"'));
 assert.equal(s.applied.numericTags.get(a.id),"float");
 assert.equal(s.endpoint(b.id,"E",a).outcome.status,"OK");
 assert.equal(s.applied.numericTags.get(a.id),"float");
 const before=s.sessionSnapshot,r=await s.run();assert.equal(r.result,7);
 assert.equal(s.sessionSnapshot,before);assert.equal(r.program.numericTags.get(r.resultEndpoint.id),"float");
 s.adopt();assert.equal(s.applied,r.program);assert.equal(s.applied.numericTags.get(a.id),"float");
 assert.equal(s.atomic([{op:"setNode",id:a.id,kind:"number",payload:8}]).outcome.status,"OK");
 assert.equal(s.applied.numericTags.get(a.id),"unsigned");
 assert.equal(s.applied.state.mo.relations.get(b.id).target.id,a.id);
 assert.equal((await s.run()).result,8);
});
test("I1-C02 explicit DATA versus EXEC, no old runtime selection",async()=>{
 const s=createUnifiedSession('{"$obj":7,"$objref":null}');
 assert.equal(s.data().mode,"DATA");assert.deepEqual(s.branch.result,{$obj:7,$objref:null});
 assert.deepEqual(s.branch.trace,[]);assert.equal(s.history.length,0);
 const before=s.sessionSnapshot;assert.equal(await s.run(),null);assert.equal(s.lastReject.diagnostic,"NO_CONTROLLER");assert.equal(s.sessionSnapshot,before);
 for(const key of ["runPC2","step","inspect","adoptPC2"])assert.equal(key in s,false);
});
test("I1-C03 local raw import preserves numeric tokens; model-only E1 import explicitly starts default M",async()=>{
 const raw='{"$obj":7.0,"$rel":"="}';assert.equal(await readLocalJSON(raw),raw);
 const s=createUnifiedSession(raw),r=await s.run();assert.equal(r.program.numericTags.get(r.resultEndpoint.id),"float");
 const other=createUnifiedSession();assert.equal(other.importExact(s.lossless()),true);
 const rr=await other.run();assert.equal(rr.result,7);assert.equal(rr.program.numericTags.get(rr.resultEndpoint.id),"unsigned");
});
test("I1-C04 C2 public authored examples cover accepted PC4 distinctions",async()=>{
 for(const [name,value] of [["C2 roles",{out:7}],["C2 caller",11],["C2 child",22],["C2 literal",{$ref:"$ent/A"}]]){
  const s=createUnifiedSession(examples[name]);assert.deepEqual((await s.run()).result,value);
 }
 const s=createUnifiedSession(examples["C2 conflict"]);assert.equal(await s.run(),null);assert.equal(s.lastReject.diagnostic,"PC4_OBJ_ROLE_CONFLICT");
});

 // Mutate only synthetic receipts; the production entry and real worker stay unchanged.
const invalidI1Receipts=[
 ["E1 dangling parent",r=>{r.program.state.frames.get(r.hostFrame).parent="absent"}],
 ["M missing",r=>{delete r.program.numericTags}],
 ["M missing live tag",r=>{r.program.numericTags.delete(r.resultEndpoint.id)}],
 ["M invalid live tag",r=>{r.program.numericTags.set(r.resultEndpoint.id,"float:-0")}],
 ["M missing registry tag",r=>{r.program.registryTags.set("seed",[])}],
 ["source root",r=>{r.program.sourceRoot={sort:"N",id:"absent"}}],
 ["namespace",r=>{r.program.namespace.set("absent","absent")}],
 ["result value",r=>{r.result=8}],
 ["result slot",r=>{r.resultSlot={sort:"P",id:"j1:source-root"}}]
];
test("I1-D01 malformed worker successes are rejected before branch publication",async t=>{
 const s=createUnifiedSession('{"$obj":7.0,"$rel":"="}',{registry:{seed:1}});
 const before=s.sessionSnapshot,applied=s.applied,good=await s.run();
 assert.equal(good.result,7);s.reset();
 const history=s.history,runs=s.runs;
 for(const [name,damage] of invalidI1Receipts){
  const r=structuredClone(good);damage(r);
  const receipt={session:r.program,result:r.result,resultSlot:r.resultSlot,hostFrame:r.hostFrame,
    diagnostic:null,attemptedTrace:r.trace,committedTrace:r.trace};
  t.mock.method(Worker.prototype,"postMessage",function(){queueMicrotask(()=>this.emit("message",receipt))});
  try{
   assert.equal(await s.run(),null,name);
   assert.equal(s.lastReject.diagnostic,"INVALID_EXECUTION_RECEIPT",name);
   assert.equal(s.branch,null,name);assert.equal(s.applied,applied,name);
   assert.equal(s.sessionSnapshot,before,name);
   assert.deepEqual(s.history,history,name);assert.deepEqual(s.runs,runs,name);
  }finally{t.mock.restoreAll()}
 }
 assert.equal((await s.run()).result,7);s.adopt();
 assert.equal(s.applied.numericTags.get(good.resultEndpoint.id),"float");
});
test("I1-D02 Adopt rechecks E1, M, root, namespace and result before replacing applied",async()=>{
 const s=createUnifiedSession('{"$obj":7.0,"$rel":"="}',{registry:{seed:1}});
 const before=s.sessionSnapshot,applied=s.applied;
 for(const [name,damage] of invalidI1Receipts){
  const r=await s.run();assert.equal(r.result,7,name);
  const history=s.history,runs=s.runs;damage(r);
  assert.throws(()=>s.adopt(),undefined,name);
  assert.equal(s.applied,applied,name);assert.equal(s.sessionSnapshot,before,name);
  assert.equal(s.branch,null,name);assert.equal(s.lastReject.kind,"adopt",name);
  assert.deepEqual(s.history,history,name);assert.deepEqual(s.runs,runs,name);
 }
 const good=await s.run();s.adopt();assert.equal(s.applied,good.program);
});

test("I2-A01 snapshot materialization and C2 logical pointer resolution",async()=>{
 const p=new MemoryDocumentProvider({code:{$objref:"input/a~1b/~0x/0",$rel:"="},data:{"a/b":{"~x":[42]}}});
 const snapshot=await p.openSnapshot(),reads=[];
 const reader={read:async(...args)=>{reads.push(args);return p.read(...args)}};
 const s=await openDocumentSession(reader,snapshot,{source:"code",bindings:{input:"data"},readableDocumentIds:["code","data"],entry:"EXEC"});
 assert.deepEqual(reads,[[snapshot,"code"],[snapshot,"data"]]);
 assert.equal((await s.run()).result,42);s.adopt();
 assert.equal(reads.length,2);
 assert.deepEqual(await p.read(snapshot,"data"),{"a/b":{"~x":[42]}});
});
test("I2-A02 explicit read admission precedes every read; null differs from missing",async()=>{
 const p=new MemoryDocumentProvider({code:{$objref:"input",$rel:"="},data:null,secret:42});
 const snapshot=await p.openSnapshot(),reads=[];
 const reader={read:async(...args)=>{reads.push(args);return p.read(...args)}};
 const selection={source:"code",bindings:{input:"data"},readableDocumentIds:["code","data"],entry:"EXEC"};
 const code=x=>e=>e?.code===x;
 for(const id of ["secret","unknown"]){
  await assert.rejects(openDocumentSession(reader,snapshot,{...selection,bindings:{input:id}}),code("ACCESS_DENIED"));
  assert.equal(reads.length,0);
 }
 await assert.rejects(openDocumentSession(reader,snapshot,{...selection,bindings:{input:"code"}}),code("INVALID_REFERENCE"));
 assert.equal(reads.length,0);
 await assert.rejects(openDocumentSession(reader,{},selection),code("INVALID_REFERENCE"));
 const foreign=await new MemoryDocumentProvider({}).openSnapshot();
 await assert.rejects(openDocumentSession(reader,foreign,selection),code("INVALID_REFERENCE"));
 await assert.rejects(p.openSnapshot("old"),code("SNAPSHOT_UNAVAILABLE"));
 await assert.rejects(openDocumentSession(reader,snapshot,{...selection,bindings:{input:"unknown"},readableDocumentIds:["code","unknown"]}),code("NOT_FOUND"));
 const s=await openDocumentSession(reader,snapshot,selection);
 assert.equal((await s.run()).result,null);
});
test("I2-A03 DATA is not EXEC and ungranted globals never read provider",async()=>{
 const p=new MemoryDocumentProvider({code:{$objref:"secret",$rel:"="},secret:42});
 const snapshot=await p.openSnapshot(),reads=[];let writes=0;
 const reader={read:async(...args)=>{reads.push(args);return p.read(...args)},commit(){writes++;throw Error("unexpected writer")}};
 const selection={source:"code",readableDocumentIds:["code"]};
 const data=await openDocumentSession(reader,snapshot,selection);
 assert.deepEqual(data.data().result,{$objref:"secret",$rel:"="});
 assert.equal(data.executable,false);assert.equal(await data.run(),null);assert.equal(data.lastReject.diagnostic,"ACCESS_DENIED");
 data.edit('{"$obj":7,"$rel":"="}');assert.equal(data.apply(),true);assert.equal(await data.run(),null);
 const exec=await openDocumentSession(reader,snapshot,{...selection,entry:"EXEC"});
 const before=exec.sessionSnapshot;
 assert.equal(await exec.run(),null);assert.equal(exec.lastReject.diagnostic,"GLOBAL_NOT_FOUND");assert.equal(exec.sessionSnapshot,before);
 assert.deepEqual(reads,[[snapshot,"code"],[snapshot,"code"]]);assert.equal(writes,0);
});
test("I2-A04 actual worker transfer does not transfer snapshot authority",async()=>{
 const p=new MemoryDocumentProvider({code:{$obj:7,$rel:"="}}),snapshot=await p.openSnapshot();
 const source='import {parentPort,workerData} from "node:worker_threads";parentPort.postMessage(workerData)';
 const clone=await new Promise((resolve,reject)=>{
  const w=new Worker(new URL("data:text/javascript,"+encodeURIComponent(source)),{workerData:snapshot});
  w.once("message",resolve);w.once("error",reject);
 });
 await assert.rejects(p.read(clone,"code"),e=>e.code==="INVALID_REFERENCE");
 const s=await openDocumentSession(p,snapshot,{source:"code",readableDocumentIds:["code"],entry:"EXEC"});
 assert.equal((await s.run()).result,7);
});
test("I2-A05 strict provider value admission and error redaction",async()=>{
 const cycle={};cycle.self=cycle;
 for(const value of [NaN,Infinity,undefined,1n,()=>0,cycle]){
  await assert.rejects(openDocumentSession({async read(){return value}}, {},{source:"d",readableDocumentIds:["d"],entry:"EXEC"}),e=>e.code==="INVALID_REFERENCE");
 }
 await assert.rejects(openDocumentSession({async read(){throw portError("INTEGRITY_FAILURE","secret payload")}}, {},{source:"d",readableDocumentIds:["d"]}),e=>e.code==="INTEGRITY_FAILURE"&&!e.message.includes("secret"));
});
test("I2-A06 actual C2 mutation, adoption and snapshot isolation",async()=>{
 const code=JSON.parse(examples["C2 filter / patch / filter"]);
 const p=new MemoryDocumentProvider({code}),snapshot=await p.openSnapshot();
 const selection={source:"code",readableDocumentIds:["code"],entry:"EXEC"};
 const a=await openDocumentSession(p,snapshot,selection),b=await openDocumentSession(p,snapshot,selection);
 const before=b.sessionSnapshot;
 const first=await a.run();assert.deepEqual(first.result,[null]);a.adopt();
 assert.equal(a.applied,first.program);assert.equal(JSON.parse(a.appliedText).filter.$sub.$rel,"is_null");
 assert.equal(b.sessionSnapshot,before);assert.deepEqual(await p.read(snapshot,"code"),code);
 const second=await a.run();assert.deepEqual(second.trace.filter(e=>e.op==="iterator-exit").map(e=>e.result),[[null],[null]]);
 a.reset();const state=a.sessionSnapshot;
 assert.equal(await a.run({maxTimeMs:1}),null);assert.equal(a.sessionSnapshot,state);
 assert.equal(a.lastReject.diagnostic,"EXECUTION_TIMEOUT");
});
test("I2-A07 finite actual C2 mutation stress has no provider write or reread",async()=>{
 const code={value:0,$rel:[...Array.from({length:64},(_,i)=>({$obj:i+1,$rel:"=",$subref:"$ent/value"})),{$objref:"$ent/value",$rel:"="}]};
 const p=new MemoryDocumentProvider({code}),snapshot=await p.openSnapshot();let writes=0,reads=0;
 const reader={read(...args){reads++;return p.read(...args)},commit(){writes++;throw Error("unexpected writer")}};
 const s=await openDocumentSession(reader,snapshot,{source:"code",readableDocumentIds:["code"],entry:"EXEC"});
 const r=await s.run();assert.equal(r.result,64);
 assert.ok(r.trace.filter(e=>e.op==="copy"&&e.status==="OK").length>=64);
 s.adopt();assert.equal((await s.run()).result,64);assert.equal(writes,0);assert.equal(reads,1);
 assert.deepEqual(await p.read(snapshot,"code"),code);
});

test("I2-B01 aggregate provider admission refuses before later documents or worker",async()=>{
 const reads=[],large=Array(60000).fill(0);
 const reader={async read(_snapshot,id){reads.push(id);return id==="source"?null:large}};
 await assert.rejects(openDocumentSession(reader,{},{
  source:"source",bindings:{a:"a",b:"b",tail:"tail"},
  readableDocumentIds:["source","a","b","tail"],entry:"EXEC"
 }),e=>e.code==="RESOURCE_LIMIT");
 assert.deepEqual(reads,["source","a","b"]);
});
test("I2-B02 equal provider payloads remain independent working occurrences",async()=>{
 const code={$rel:[{$obj:9,$rel:"=",$subref:"left/n"},{$objref:"right/n",$rel:"="}]};
 const p=new MemoryDocumentProvider({code,a:{n:1},b:{n:1}}),snapshot=await p.openSnapshot();
 const s=await openDocumentSession(p,snapshot,{
  source:"code",bindings:{left:"a",right:"b"},readableDocumentIds:["code","a","b"],entry:"EXEC"
 });
 const r=await s.run();assert.equal(r.result,1);
 const {mo}=r.program.state;
 const a=mo.relations.get(r.program.namespace.get("left")),b=mo.relations.get(r.program.namespace.get("right"));
 assert.notEqual(a.target.id,b.target.id);
 const member=e=>[...mo.relations.values()].find(x=>x.owner.sort==="N"&&x.owner.id===e.target.id&&x.label.kind==="key"&&x.label.value==="n");
 const an=member(a).target.id,bn=member(b).target.id;
 assert.notEqual(an,bn);assert.equal(mo.nodes.get(an).payload,9);assert.equal(mo.nodes.get(bn).payload,1);
 s.adopt();assert.equal(s.applied,r.program);
 assert.deepEqual(await p.read(snapshot,"a"),{n:1});assert.deepEqual(await p.read(snapshot,"b"),{n:1});
});
test("I2-B03 explicit EXEC authorizes selected working code; ungranted dynamic load rolls back",async()=>{
 const code={$rel:"helper"},helper={$obj:7,$rel:"="};
 const late={$rel:[{$obj:9,$rel:"=",$subref:"data/n"},{$ref:"ungranted"}]};
 const p=new MemoryDocumentProvider({code,helper,late,data:{n:1},ungranted:{$obj:99,$rel:"="}}),snapshot=await p.openSnapshot();
 const reads=[];let writes=0;
 const reader={read(...args){reads.push(args[1]);return p.read(...args)},commit(){writes++;throw Error("unexpected writer")}};
 const selection={source:"code",bindings:{helper:"helper"},readableDocumentIds:["code","helper"]};
 const data=await openDocumentSession(reader,snapshot,selection);
 assert.deepEqual(data.data().result,code);assert.equal(await data.run(),null);
 assert.equal(data.lastReject.diagnostic,"ACCESS_DENIED");
 const exec=await openDocumentSession(reader,snapshot,{...selection,entry:"EXEC"});
 assert.equal((await exec.run()).result,7);
 const s=await openDocumentSession(reader,snapshot,{source:"late",bindings:{data:"data"},readableDocumentIds:["late","data"],entry:"EXEC"});
 const before=s.sessionSnapshot;
 assert.equal(await s.run(),null);assert.equal(s.lastReject.diagnostic,"GLOBAL_NOT_FOUND");
 assert.ok(s.lastReject.attemptedTrace.some(e=>e.op==="copy"&&e.status==="OK"));
 assert.equal(s.sessionSnapshot,before);assert.equal(s.branch,null);assert.equal(s.history.length,0);
 assert.deepEqual(await p.read(snapshot,"data"),{n:1});
 assert.deepEqual(reads,["code","helper","code","helper","late","data"]);assert.equal(writes,0);
});

test("I2-C01 provider materialization rejects oversized text before later reads",async()=>{
 const reads=[],large="x".repeat(4*1024*1024+1);
 const reader={async read(_snapshot,id){reads.push(id);return id==="source"?null:large}};
 await assert.rejects(openDocumentSession(reader,{},{
  source:"source",bindings:{a:"a",b:"b",tail:"tail"},
  readableDocumentIds:["source","a","b","tail"],entry:"EXEC"
 }),e=>e.code==="RESOURCE_LIMIT");
 assert.deepEqual(reads,["source","a","b"]);
});
test("I2-C02 actual worker message contains only selected detached working inputs",async t=>{
 const p=new MemoryDocumentProvider({code:{$objref:"input/n",$rel:"="},data:{n:7},private:{secret:"not granted"}});
 const snapshot=await p.openSnapshot(),messages=[];
 const post=Worker.prototype.postMessage;
 t.mock.method(Worker.prototype,"postMessage",function(value,...args){
  messages.push(structuredClone(value));return post.call(this,value,...args);
 });
 const s=await openDocumentSession(p,snapshot,{
  source:"code",bindings:{input:"data"},readableDocumentIds:["code","data"],entry:"EXEC"
 });
 assert.equal((await s.run()).result,7);assert.equal(messages.length,1);
 const m=messages[0];
 assert.deepEqual(Object.keys(m).sort(),["options","session"]);
 assert.deepEqual(Object.keys(m.session).sort(),["allocator","host","namespace","numericTags","registry","registryTags","sourceRoot","state"]);
 assert.deepEqual([...m.session.registry],[["input",{n:7}]]);
 assert.equal(m.session.namespace.size,0);
 assert.deepEqual(Object.keys(m.options).sort(),["clockProfile","countOperations","growthGrant","materialization","pc4Profile","s6bProfile"]);
});
test("I2-C03 malformed failed worker receipts refuse original W without publishing",async t=>{
 const p=new MemoryDocumentProvider({code:{$obj:7,$rel:"="}}),snapshot=await p.openSnapshot();
 const s=await openDocumentSession(p,snapshot,{source:"code",readableDocumentIds:["code"],entry:"EXEC"});
 const before=s.sessionSnapshot,applied=s.applied;
 for(const damage of [{attemptedTrace:"bad"},{result:1},{resultSlot:"bad"},{hostFrame:"bad"},{diagnostic:""}]){
  const receipt={diagnostic:"NO_CONTROLLER",result:null,resultSlot:null,hostFrame:null,attemptedTrace:[],committedTrace:[],...damage};
  t.mock.method(Worker.prototype,"postMessage",function(){queueMicrotask(()=>this.emit("message",receipt))});
  try{
   assert.equal(await s.run(),null);assert.equal(s.lastReject.diagnostic,"INVALID_EXECUTION_RECEIPT");
   assert.deepEqual(s.lastReject.attemptedTrace,[]);assert.equal(s.applied,applied);
   assert.equal(s.sessionSnapshot,before);assert.equal(s.branch,null);assert.equal(s.history.length,0);
  }finally{t.mock.restoreAll()}
 }
 assert.equal((await s.run()).result,7);
});
test("I2-C04 late worker termination cannot publish successful receipt",async t=>{
 let now=0;
 const terminate=Worker.prototype.terminate;
 t.mock.method(performance,"now",()=>now);
 t.mock.method(Worker.prototype,"postMessage",function(){queueMicrotask(()=>this.emit("message",{ok:true}))});
 t.mock.method(Worker.prototype,"terminate",async function(){
  const result=await terminate.call(this);now=1001;return result;
 });
 const receipt=await runDeadlineWorker(new URL("../research/pc3-s5c1/execution-worker.mjs",import.meta.url),{},1000);
 assert.deepEqual(receipt,{status:"EXECUTION_TIMEOUT"});
});
