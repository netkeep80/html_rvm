import {parentPort} from "node:worker_threads";
parentPort.once("message",async()=>{
  await import("./first-stage.mjs");
  if(process.exitCode)throw new Error("historical witness failed");
  parentPort.postMessage({completed:true});
});
