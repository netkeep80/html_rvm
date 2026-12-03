import {executePC3S4DeadlineCore} from "../pc2/a1-contextual-json.mjs";
const node=typeof process!=="undefined"&&!!process.versions?.node;
const execute=({session,options})=>executePC3S4DeadlineCore(session,options);
if(node){
  const {parentPort}=await import("node:worker_threads");
  parentPort.once("message",request=>parentPort.postMessage(execute(request)));
}else{
  globalThis.onmessage=event=>globalThis.postMessage(execute(event.data));
}
