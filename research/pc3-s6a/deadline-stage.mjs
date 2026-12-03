// Corpus and evidence remain private inside the worker. Only the completion
// receipt crosses the worker boundary; the parent accepts the private file
// only after the deadline supervisor has accepted the receipt.
import {runDeadlineWorker} from "../pc3-s5c1/deadline.mjs";
import {rmSync} from "node:fs";
const [raw,perf,out,ms]=process.argv.slice(2);
if(!raw||!perf||!out)throw new Error("raw perf out maxTimeMs required");
const r=await runDeadlineWorker(new URL("./deadline-stage-worker.mjs",import.meta.url),null,Number(ms),{argv:[raw,perf,out,"--deadline-core"]});
if(r.status!=="OK"||r.value?.completed!==true){
  for(const path of [out,out+".stage-4",out+".stage-5"])rmSync(path,{force:true});
  console.error("S6a DEADLINE STAGE",r.status);
  process.exitCode=1;
}else console.log("S6a DEADLINE STAGE WORKER COMPLETED",Number(ms));
