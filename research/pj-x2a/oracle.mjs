// Oracle-only runner. Candidates must not import this module.
import {deserializeLosslessMO,executeMO,executeMOAtomically,losslessMOObject,N} from "../../src/mo-core.js";
import {embedPlainJSON,applyJSONOperation,projectPlainJSON,SequentialMOAllocator} from "../../src/mo-json.js";
export function observe(state,allocator){
 return {G:losslessMOObject(state),V:state.roots.map(root=>{
  try{return {status:"OK",value:projectPlainJSON(state,root)}}catch(e){if(!e.diagnostic)throw e;return {status:"THROW",diagnostic:e.diagnostic}}
 }),allocator:allocator?{N:allocator.nodeCounter,P:allocator.relationCounter}:null};
}
export function runOracle(fixture){
 const f=structuredClone(fixture);
 // F uses a separate allocator for the one JSON refusal; observe it separately.
 const allocator=new SequentialMOAllocator();
 let state=f.state?deserializeLosslessMO(f.state):embedPlainJSON(f.value,{allocator}).state;
 const initial=observe(state,allocator), ledger=[];
 for(const step of f.steps){
  const before=observe(state,allocator);
  let outcome,transition;
  try{
   const t=step.api==="core"?executeMO(state,step.action):step.api==="atomic"?executeMOAtomically(state,step.action):applyJSONOperation(state,step.action,{root:step.root?N(step.root):state.roots[0],allocator});
   outcome=t.outcome;state=t.state;
   transition={outcome:t.outcome,persistence:t.persistence,born:t.born,dead:t.dead,...(Object.hasOwn(t,"trace")?{trace:t.trace}:{})};
  }catch(e){if(!e.diagnostic)throw e;outcome={status:"THROW",diagnostic:e.diagnostic};transition={outcome};}
  ledger.push({step,before,transition,after:observe(state,allocator)});
 }
 return {id:f.id,initial,ledger};
}
