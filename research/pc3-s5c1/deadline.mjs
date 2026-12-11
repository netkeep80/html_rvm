import {validateSessionPublication} from "../pc2/a1-contextual-json.mjs";

// Host-side watchdog. Timer covers worker startup, execution and receipt.
// Monotonic recheck rejects late delivery even when the host event loop is delayed.
const node=typeof process!=="undefined"&&!!process.versions?.node;
const WorkerClass=node?(await import("node:worker_threads")).Worker:globalThis.Worker;
export const validDeadline=ms=>Number.isSafeInteger(ms)&&ms>0&&ms<=2147483647;

export function runDeadlineWorker(url,request,maxTimeMs,{argv=[]}={}){
  if(!validDeadline(maxTimeMs))return Promise.resolve({status:"INVALID_EXECUTION_DEADLINE"});
  const deadline=performance.now()+maxTimeMs;
  return new Promise(resolve=>{
    let worker,timer,settled=false;
    const finish=async(status,value)=>{
      if(settled)return;
      if(performance.now()>=deadline)status="EXECUTION_TIMEOUT";
      settled=true;clearTimeout(timer);
      try{await worker?.terminate();}
      catch{if(status!=="EXECUTION_TIMEOUT")status="EXECUTION_WORKER_FAILED";}
      if(performance.now()>=deadline)status="EXECUTION_TIMEOUT";
      resolve(status==="OK"?{status,value}:{status});
    };
    timer=setTimeout(()=>void finish("EXECUTION_TIMEOUT"),maxTimeMs);
    try{
      worker=new WorkerClass(url,node?{type:"module",argv}:{type:"module"});
      if(node){
        worker.on("message",value=>void finish("OK",value));
        worker.on("error",()=>void finish("EXECUTION_WORKER_FAILED"));
        worker.on("messageerror",()=>void finish("EXECUTION_WORKER_FAILED"));
        worker.on("exit",()=>void finish("EXECUTION_WORKER_FAILED"));
      }else{
        worker.onmessage=e=>void finish("OK",e.data);
        worker.onerror=()=>void finish("EXECUTION_WORKER_FAILED");
        worker.onmessageerror=()=>void finish("EXECUTION_WORKER_FAILED");
      }
      worker.postMessage(request);
      if(performance.now()>=deadline)void finish("EXECUTION_TIMEOUT");
    }catch{void finish("EXECUTION_WORKER_FAILED");}
  });
}

function refused(session,diagnostic){
  return {session,result:null,resultSlot:null,hostFrame:null,diagnostic,attemptedTrace:[],committedTrace:[]};
}
// Historical/profile comparison entry. The original host session is never transferred or
// modified; structured clone makes the worker's input private.
export async function executePC3S4Timed(session,{maxTimeMs,materialization=4096,countOperations=false,growthGrant,clockProfile,s6bProfile,pc4Profile}={}){
  const receipt=await runDeadlineWorker(new URL("./execution-worker.mjs",import.meta.url),
    {session,options:{materialization,countOperations,growthGrant,clockProfile,s6bProfile,pc4Profile}},maxTimeMs);
  if(receipt.status!=="OK")return refused(session,receipt.status);
  const run=receipt.value;
  if(!run||typeof run!=="object"||!Array.isArray(run.committedTrace))return refused(session,"EXECUTION_WORKER_FAILED");
  return run.diagnostic===null?run:{...run,session,committedTrace:[]};
}

// Fixed I1 entry: one C2 dispatcher, the existing indexed worker and watchdog.
// No grammar/profile selection is exposed here. Host-granted growth and resource
// bounds remain explicit; the admitted clock/text/exception rules are reused.
export async function executeC2Timed(session,{maxTimeMs,materialization=4096,countOperations=false,growthGrant}={}){
  const run=await executePC3S4Timed(session,{maxTimeMs,materialization,countOperations,growthGrant,
    pc4Profile:"role-forms-v1",clockProfile:"steady_clock/microseconds",s6bProfile:"exceptions-output-text"});
  if(typeof run.diagnostic==="string"){
    if(!run.diagnostic||run.result!==null||run.resultSlot!==null||run.hostFrame!==null||!Array.isArray(run.attemptedTrace))
      return refused(session,"INVALID_EXECUTION_RECEIPT");
    return run;
  }
  try{
    if(run.diagnostic!==null||!Array.isArray(run.attemptedTrace))throw Error("INVALID_EXECUTION_RECEIPT");
    validateSessionPublication(run.session,null,run);
    return run;
  }catch{return refused(session,"INVALID_EXECUTION_RECEIPT");}
}
