// R4: observational instrumentation of a private runtime copy only.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
const path=process.argv[2];
let source=readFileSync(path,"utf8");
function patch(anchor,replacement){
  assert.equal(source.split(anchor).length,2,"exact telemetry anchor required");
  source=source.replace(anchor,replacement);
}
const helpers=`import {writeSync as s5c2TelemetryWrite} from "node:fs";
const s5c2TelemetryStart=performance.now();
let s5c2TelemetryLast=s5c2TelemetryStart,s5c2TelemetryPreviousOps=0,s5c2TelemetryStage="entry";
function s5c2Telemetry(tx,event,stage){
  const budget=tx.executionBudget;
  if(!budget?.timed||!budget.countOperations)return;
  const now=performance.now();
  if(event==="progress"&&now-s5c2TelemetryLast<30000)return;
  if(stage)s5c2TelemetryStage=stage;
  const memory=process.memoryUsage();
  const data={event,stage:s5c2TelemetryStage,elapsedMs:Math.round(now-s5c2TelemetryStart),
    intervalMs:Math.round(now-s5c2TelemetryLast),operations:budget.operations,
    intervalOperations:budget.operations-s5c2TelemetryPreviousOps,
    realOperations:budget.operations-budget.probeFuel,probeOperations:budget.probeFuel,
    probe:!!tx.isProbe,multiHDepth:tx.multiHDepth??0,
    currentTraceEvents:tx.attemptedTrace.length,
    localMaterialized:tx.materializationLimit-tx.materializationRemaining,
    probeMaterialized:budget.probeMaterialized,
    rssKiB:Math.round(memory.rss/1024),heapUsedKiB:Math.round(memory.heapUsed/1024)};
  // A Worker may be terminated without draining its console transport.
  // Emit only numeric counters and fixed stage names directly to stderr.
  s5c2TelemetryWrite(2,"S5C.2 PROGRESS "+JSON.stringify(data)+"\\n");
  s5c2TelemetryLast=now;s5c2TelemetryPreviousOps=budget.operations;
}
`;
const fuel='    if(budget.countOperations){budget.operations++;if(tx.isProbe)budget.probeFuel++;}';
patch(fuel,fuel+'\n    if(budget.countOperations&&budget.operations%16384===0)s5c2Telemetry(tx,"progress");');
const address='    record(tx, { op: "exec-address", frame: frameId, address: name, slot: resolved.slot.id });';
patch(address,address+'\n    if(!tx.isProbe&&(name==="#/CalculateMeanValues"||name==="#/CalculateTotalValues"))s5c2Telemetry(tx,"stage-enter",name);');
const accounting='function recordS4Accounting(tx,status) {\n  if(tx.profile!==EXEC_PROFILE_PC3_S4)return;';
patch(accounting,accounting+'\n  s5c2Telemetry(tx,status==="OK"?"execution-ok":"execution-reject");');
writeFileSync(path,helpers+source);
