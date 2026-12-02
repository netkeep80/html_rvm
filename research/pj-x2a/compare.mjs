import {isDeepStrictEqual} from "node:util";
import {main,auxiliary} from "./fixtures.mjs";
import {runOracle} from "./oracle.mjs";
import {initialize} from "./carrier.mjs";

// Independent reconciliation against the observed G and declared owner-local layout.
// Never call the carrier's counting implementation to obtain expected counts.
// These are model units, not bytes, and the two prefixes are logical allocator
// conventions, not a claim that two additional JS fields are allocated.
export function expectedModelCounts(observation){
 const {G,allocator}=observation??{};
 if(!G||!Array.isArray(G.nodes)||!Array.isArray(G.relations)||!Array.isArray(G.roots)||
    !Array.isArray(G.used?.N)||!Array.isArray(G.used?.P)||
    !Number.isSafeInteger(allocator?.N)||allocator.N<1||
    !Number.isSafeInteger(allocator?.P)||allocator.P<1)throw Error("ACCOUNTING_OBSERVATION_MISSING");
 const n=G.nodes.length, containers=G.nodes.filter(x=>x.kind==="array"||x.kind==="object").length;
 const incidences=G.relations.filter(p=>p.owner[0]==="N"&&(p.label.kind==="key"||p.label.kind==="index"));
 const slots=incidences.length, overlay=G.relations.length-slots;
 const buckets=new Set(incidences.map(p=>JSON.stringify([p.owner,p.label.kind,p.label.value]))).size;
 return {containerCells:containers,scalarCells:n-containers,cellIdentityKeys:n,memberMaps:n,
  bucketKeys:buckets,bucketLists:buckets,incidenceSlots:slots,incidenceIds:slots,incidenceTargetRefs:slots,
  overlayRecords:overlay,overlayKeys:overlay,overlayOwnerRefs:overlay,overlayLabels:overlay,overlayTargetRefs:overlay,
  rootRefs:G.roots.length,usedN:G.used.N.length,usedP:G.used.P.length,
  allocatorCounters:2,allocatorPrefixes:2,profileFlag:1};
}
export function checkAccounting(observation,actual,collectionError){
 const issues=[];
 if(collectionError)issues.push("COUNT_COLLECTION_ERROR");
 let expected;
 try{expected=expectedModelCounts(observation)}catch(e){issues.push(String(e.message))}
 if(!actual||typeof actual!=="object"||Array.isArray(actual)||
    ![Object.prototype,null].includes(Object.getPrototypeOf(actual)))issues.push("COUNT_VECTOR_MISSING_OR_INVALID");
 else if(expected){
  const keys=Object.keys(actual).sort(),required=Object.keys(expected).sort();
  if(!isDeepStrictEqual(keys,required))issues.push("COUNT_FIELDS_MISMATCH");
  for(const k of required){
   if(!Number.isSafeInteger(actual[k])||actual[k]<0)issues.push("COUNT_INVALID:"+k);
   else if(actual[k]!==expected[k])issues.push("COUNT_INCONSISTENT:"+k);
  }
 }
 return {status:issues.length?"ACCOUNTING_FAIL":"ACCOUNTING_PASS",pass:!issues.length,issues,expected,actual,collectionError};
}
const capture=fn=>{try{return {value:structuredClone(fn())}}catch(e){return {error:String(e)}}};
const semanticStatus=t=>["OK","REJECT","THROW"].includes(t?.outcome?.status);
const sameTransition=(a,b)=>isDeepStrictEqual(a,b);
function readState(candidate){
 const obs=capture(()=>candidate.observe());
 const cost=capture(()=>candidate.count());
 const accounting=checkAccounting(obs.value,cost.value,cost.error);
 return {observation:obs.value,observationError:obs.error,cost:cost.value,accounting};
}
function runAdmitted(f,o,hybrid,make){
 let candidate,error;
 try{candidate=make(structuredClone(f),hybrid)}catch(e){error=String(e)}
 const start=candidate?readState(candidate):null;
 const initial=start?.observation,initialCost=start?.cost;
 const init=candidate&&!start.observationError&&isDeepStrictEqual(initial,o.initial)?"OK":"INIT_MISMATCH";
 const initialAccounting=start?.accounting??checkAccounting(undefined,undefined,error);
 const rows=[];let halted=init!=="OK";
 for(const [i,step] of f.steps.entries()){
  const expected=o.ledger[i],base={ordinal:i+1,admitted:true,attempted:false,executed:false,observationComplete:false,matched:false,refusal:false};
  if(halted){rows.push({...base,status:"NOT_RUN",phase:"HALTED",accountingStatus:"NOT_RUN"});continue}
  const pre=readState(candidate),before=pre.observation,beforeCost=pre.cost;
  // A pre-operation observation failure is not an attempted or executed operation.
  if(pre.observationError||!isDeepStrictEqual(before,expected.before)){
   rows.push({...base,status:"SUPPORTED_MISMATCH",phase:"BEFORE_OPERATION",error:pre.observationError,
    actual:{before},expected,beforeCost,beforeAccounting:pre.accounting,accountingStatus:pre.accounting.pass?"NOT_RUN":"ACCOUNTING_FAIL"});
   halted=true;continue;
  }
  const command=structuredClone(step);
  const call=capture(()=>candidate.step(command));
  const transition=call.value,refusal=transition?.outcome?.status==="OUT_OF_SCOPE_OP";
  // A returned semantic channel, including expected THROW, is an executed
  // transition. An unexpected JS exception or carrier refusal is not.
  const executed=!call.error&&!refusal&&semanticStatus(transition);
  const post=readState(candidate),after=post.observation,afterCost=post.cost;
  const actual={before,transition,after};
  const observationComplete=executed&&!post.observationError&&
    before!==undefined&&after!==undefined&&
    isDeepStrictEqual(Object.keys(after??{}).sort(),Object.keys(expected.after).sort())&&
    // Shape/field presence is distinct from equality of values.
    hasFields(transition,expected.transition)&&hasFields(after,expected.after);
  const matched=observationComplete&&sameTransition(actual,{before:expected.before,transition:expected.transition,after:expected.after});
  const accountingPass=pre.accounting.pass&&post.accounting.pass;
  let nonmutation;
  if(refusal){
   const observed=!post.observationError&&hasFields(after,before);
   nonmutation={observationAvailable:observed,
    semanticUnchanged:observed&&isDeepStrictEqual(before.G,after.G)&&isDeepStrictEqual(before.V,after.V),
    allocatorUnchanged:observed&&isDeepStrictEqual(before.allocator,after.allocator),
    countsUnchanged:accountingPass&&isDeepStrictEqual(beforeCost,afterCost)};
   nonmutation.pass=nonmutation.semanticUnchanged&&nonmutation.allocatorUnchanged&&nonmutation.countsUnchanged;
  }
  const phase=refusal?"OUT_OF_SCOPE_OP":call.error?"OPERATION_EXCEPTION":!executed?"NO_SEMANTIC_OUTCOME":
    !observationComplete?"AFTER_OPERATION_OBSERVATION":matched?"COMPARED":"SEMANTIC_COMPARISON";
  rows.push({...base,attempted:true,executed,observationComplete,matched,refusal,phase,
   status:matched?(step.status==="OK"?"SUPPORTED_MATCH":"ORACLE_REJECT_MATCH"):"SUPPORTED_MISMATCH",
   refusalStatus:refusal?"OUT_OF_SCOPE_OP":undefined,nonmutation,error:call.error??post.observationError,
   actual,expected,beforeCost,afterCost,beforeAccounting:pre.accounting,afterAccounting:post.accounting,
   accountingStatus:accountingPass?"ACCOUNTING_PASS":"ACCOUNTING_FAIL"});
  // Accounting failure does not hide otherwise obtainable semantic evidence.
  halted=!matched;
 }
 const accountingPass=initialAccounting.pass&&rows.every(row=>row.accountingStatus==="ACCOUNTING_PASS");
 return {id:f.id,admitted:true,init,initial,initialCost,initialAccounting,error:error??start?.observationError,
  accountingStatus:accountingPass?"ACCOUNTING_PASS":"ACCOUNTING_FAIL",rows};
}
// Compare required field presence recursively. Arrays can legitimately change
// cardinality under a wrong result; presence is not a semantic equality test.
function hasFields(actual,expected){
 if(expected===null||typeof expected!=="object")return actual!==undefined;
 if(actual===null||typeof actual!=="object")return false;
 if(Array.isArray(expected))return Array.isArray(actual)&&actual.every((v,i)=>i>=expected.length||hasFields(v,expected[i]));
 return Object.keys(expected).every(k=>Object.hasOwn(actual,k)&&hasFields(actual[k],expected[k]));
}
function excluded(f){
 return {id:f.id,admitted:false,init:"OUT_OF_SCOPE_INIT",reason:"SCENARIO_NOT_ADMITTED",
  accountingStatus:"N/A",rows:f.steps.map((_,i)=>({ordinal:i+1,admitted:false,attempted:false,executed:false,
   observationComplete:false,matched:false,refusal:false,status:"OUT_OF_SCOPE_INIT",accountingStatus:"N/A"}))};
}
function commonReport(reports){
 const [aggregate,hybrid]=reports,rows=[];
 for(const a of aggregate.fixtures.filter(f=>f.admitted)){
  const b=hybrid.fixtures.find(f=>f.id===a.id&&f.admitted);
  if(!b)continue;
  for(const ar of a.rows){
   const br=b.rows.find(r=>r.ordinal===ar.ordinal);
   if(!br||!ar.admitted||!br.admitted)continue;
   const semanticMatched=ar.matched&&br.matched;
   const accountingComplete=ar.accountingStatus==="ACCOUNTING_PASS"&&br.accountingStatus==="ACCOUNTING_PASS";
   const comparable=semanticMatched&&accountingComplete;
   rows.push({fixture:a.id,ordinal:ar.ordinal,aggregateStatus:ar.status,hybridStatus:br.status,
    semanticMatched,accountingComplete,comparable,
    costs:comparable?{aggregate:{before:ar.beforeCost,after:ar.afterCost},hybrid:{before:br.beforeCost,after:br.afterCost}}:null});
  }
 }
 return {planned:rows.length,matched:rows.filter(r=>r.semanticMatched).length,
  comparable:rows.filter(r=>r.comparable).length,complete:rows.length===16&&rows.every(r=>r.comparable),rows};
}
export function runComparison(make=initialize){
 const oracle=new Map([...main,...auxiliary].map(f=>[f.id,runOracle(f)]));
 const reports=[];
 for(const hybrid of [false,true]){
  const fixtures=main.map(f=>hybrid||f.group==="ET"?runAdmitted(f,oracle.get(f.id),hybrid,make):excluded(f));
  const rows=fixtures.flatMap(f=>f.rows),planned=hybrid?46:16;
  const attempted=rows.filter(r=>r.attempted).length,executed=rows.filter(r=>r.executed).length,
   matches=rows.filter(r=>r.matched).length;
  const semanticPass=executed===planned&&matches===planned&&fixtures.every(f=>!f.admitted||f.init==="OK");
  const accountingPass=fixtures.every(f=>!f.admitted||f.accountingStatus==="ACCOUNTING_PASS");
  reports.push({carrier:hybrid?"hybrid":"aggregate",planned,attempted,executed,matches,
   C:planned/46,L:executed/planned,Q:executed?matches/executed:null,semanticPass,
   accountingPass,accountingStatus:accountingPass?"ACCOUNTING_PASS":"ACCOUNTING_FAIL",
   pass:semanticPass&&accountingPass,fixtures});
 }
 const a=oracle.get("A04"),b=oracle.get("A04b"),retired=oracle.get("A07b-retired"),fresh=oracle.get("A07b-fresh"),perm=oracle.get("A03").ledger[4];
 const controls={alias:isDeepStrictEqual(a.initial.V,b.initial.V)&&!isDeepStrictEqual(a.ledger[0].after.V,b.ledger[0].after.V),history:isDeepStrictEqual(retired.initial.V,fresh.initial.V)&&retired.ledger[0].transition.outcome.status!==fresh.ledger[0].transition.outcome.status,permutation:isDeepStrictEqual(perm.before.V,perm.after.V)&&!isDeepStrictEqual(perm.before.G,perm.after.G)};
 const common=commonReport(reports);
 return {reports,controls,common,semanticPass:reports.every(r=>r.semanticPass)&&Object.values(controls).every(Boolean),
  accountingPass:reports.every(r=>r.accountingPass),pass:reports.every(r=>r.pass)&&common.complete&&Object.values(controls).every(Boolean)};
}
