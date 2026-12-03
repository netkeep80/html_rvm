// Observational hook in a private exact candidate copy, not runtime API.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
const path=process.argv[2];let source=readFileSync(path,"utf8");
const anchor='    return executeSlot(tx, frameId, resolved.slot);';
const context='    record(tx, { op: "exec-address", frame: frameId, address: name, slot: resolved.slot.id });\n';
assert.equal(source.split(context+anchor).length,2);
source=source.replace(context+anchor,context+`    const execution=executeSlot(tx,frameId,resolved.slot);
    if(!tx.isProbe&&(name==="#/SaveFullReport2"||name==="#/SaveShortReport2"))
      s6aStageSnapshot(tx,frameId,name);
    return execution;`);
const helper=`import {writeFileSync as s6aWrite} from "node:fs";
function s6aStageSnapshot(tx,frameId,name){
  const tags=[];
  const capture=(endpoint,path)=>{for(const [p,t] of captureNumericTags(tx,endpoint))
    tags.push([JSON.stringify([...path,...JSON.parse(p)]),t]);return projectStateJSON(tx.state,endpoint);};
  const R=capture(requireRelation(tx.state,roleSlot(tx.state,frameId,"R")).target,["R"]);
  const root=requireRelation(tx.state,P(tx.namespace.get("#"))).target;
  const produced={};
  for(const key of ["MeasValues","TotalValues","FullReport","ShortReport"]){
    const members=matchingMemberRelations(tx.state,root,Key(key));
    if(members.length>1)reject("S6A_OBSERVATION_AMBIGUOUS");
    if(members.length)produced[key]=capture(members[0][1].target,["produced",key]);
  }
  s6aWrite(process.argv[4]+(name==="#/SaveFullReport2"?".stage-4":".stage-5"),JSON.stringify({stage:name,R,produced,tags}),{flag:"wx",mode:0o600});
}
`;
writeFileSync(path,helper+source);
