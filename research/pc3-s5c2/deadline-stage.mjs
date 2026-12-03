// Corpus and evidence remain private inside the worker. Only the completion
// receipt crosses the worker boundary; the parent accepts the private file
// only after the deadline supervisor has accepted the receipt.
import {runDeadlineWorker} from "../pc3-s5c1/deadline.mjs";
import {rmSync} from "node:fs";
const [raw,perf,out,ms]=process.argv.slice(2);
if(!raw||!perf||!out)throw new Error("raw perf out maxTimeMs required");
const r=await runDeadlineWorker(new URL("./deadline-stage-worker.mjs",import.meta.url),null,Number(ms),{argv:[raw,perf,out,"--deadline-core"]});
if(r.status!=="OK"||r.value?.completed!==true){
  rmSync(out,{force:true});
  console.error("S5C.2 DEADLINE STAGE",r.status);
  process.exitCode=1;
}else console.log("S5C.2 DEADLINE STAGE WORKER COMPLETED",Number(ms));
