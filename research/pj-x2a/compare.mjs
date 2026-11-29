import {isDeepStrictEqual} from "node:util";
import {main,auxiliary} from "./fixtures.mjs";
import {runOracle} from "./oracle.mjs";
import {initialize} from "./carrier.mjs";
export function runComparison(make=initialize){
 const oracle=new Map([...main,...auxiliary].map(f=>[f.id,runOracle(f)]));
 const reports=[];
 for(const hybrid of [false,true]){
  const fixtures=[];
  for(const f of main){
   const admitted=hybrid||f.group==="ET",o=oracle.get(f.id);
   if(!admitted){fixtures.push({id:f.id,init:"OUT_OF_SCOPE_INIT",reason:"SCENARIO_NOT_ADMITTED",rows:f.steps.map((_,i)=>({ordinal:i+1,status:"OUT_OF_SCOPE_INIT"}))});continue}
   let candidate,initial,initialCost,init="OK",error;
   try{candidate=make(structuredClone(f),hybrid);initial=candidate.observe();initialCost=candidate.count();if(!isDeepStrictEqual(initial,o.initial))init="INIT_MISMATCH"}catch(e){init="INIT_MISMATCH";error=String(e)}
   const rows=[];let halted=init!=="OK";
   for(const [i,step] of f.steps.entries()){
    if(halted){rows.push({ordinal:i+1,status:"NOT_RUN"});continue}
    try{const before=candidate.observe(),beforeCost=candidate.count(),transition=candidate.step(structuredClone(step)),after=candidate.observe(),afterCost=candidate.count(),expected=o.ledger[i];
     const actual={before,transition,after};
     const match=isDeepStrictEqual(actual,{before:expected.before,transition:expected.transition,after:expected.after});
     rows.push({ordinal:i+1,status:match?(step.status==="OK"?"SUPPORTED_MATCH":"ORACLE_REJECT_MATCH"):"SUPPORTED_MISMATCH",actual,expected,beforeCost,afterCost});halted=!match;
    }catch(e){rows.push({ordinal:i+1,status:"SUPPORTED_MISMATCH",error:String(e)});halted=true}
   }
   fixtures.push({id:f.id,init,initial,initialCost,error,rows});
  }
  const rows=fixtures.flatMap(f=>f.rows),planned=hybrid?46:16,executed=rows.filter(r=>["SUPPORTED_MATCH","ORACLE_REJECT_MATCH","SUPPORTED_MISMATCH"].includes(r.status)).length,matches=rows.filter(r=>["SUPPORTED_MATCH","ORACLE_REJECT_MATCH"].includes(r.status)).length;
  reports.push({carrier:hybrid?"hybrid":"aggregate",planned,executed,matches,C:planned/46,L:executed/planned,Q:executed?matches/executed:null,pass:executed===planned&&matches===planned&&fixtures.every(f=>["OK","OUT_OF_SCOPE_INIT"].includes(f.init)),fixtures});
 }
 const a=oracle.get("A04"),b=oracle.get("A04b"),retired=oracle.get("A07b-retired"),fresh=oracle.get("A07b-fresh"),perm=oracle.get("A03").ledger[4];
 const controls={alias:isDeepStrictEqual(a.initial.V,b.initial.V)&&!isDeepStrictEqual(a.ledger[0].after.V,b.ledger[0].after.V),history:isDeepStrictEqual(retired.initial.V,fresh.initial.V)&&retired.ledger[0].transition.outcome.status!==fresh.ledger[0].transition.outcome.status,permutation:isDeepStrictEqual(perm.before.V,perm.after.V)&&!isDeepStrictEqual(perm.before.G,perm.after.G)};
 return {reports,controls,pass:reports.every(r=>r.pass)&&Object.values(controls).every(Boolean)};
}
