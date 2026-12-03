// Compare private native MO snapshots. Never print raw values on rejection.
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {compareValues} from "../pc3-s6a/compare-diagnostics.mjs";
const stages=["#/CalculateMeanValues","#/CalculateTotalValues","#/PrepareFullReport","#/SaveFullReport2","#/SaveShortReport2"];
const loads=[["performance","OK"],["#","OK"]];
const fail=code=>{throw Error(code)};
const require=(ok,code)=>{if(!ok)fail(code)};
function exact(a,b,code){require(compareValues(a,b).valueMismatch===0,code);}
function duration(s){
 require(Array.isArray(s.times)&&s.times.length===2&&s.times.every(Number.isSafeInteger),"CLOCK_INVALID");
 require(s.times[1]>=s.times[0]&&Number.isSafeInteger(s.result?.test_duration)&&s.result.test_duration===s.times[1]-s.times[0],"DURATION_INVALID");
}
function tags(s,value){
 require(Array.isArray(s.tags),"TAGS_REQUIRED");
 const map=new Map(s.tags);require(map.size===s.tags.length,"DUPLICATE_TAG");
 let count=0;
 function visit(v,path){
  if(typeof v==="number"){count++;require(["signed","unsigned","float","float:-0"].includes(map.get(JSON.stringify(path))),"MISSING_NUMERIC_TAG");}
  else if(v!==null&&typeof v==="object")for(const [k,x] of Object.entries(v))visit(x,[...path,Array.isArray(v)?Number(k):k]);
 }
 visit(value,[]);require(count===map.size,"EXTRA_NUMERIC_TAG");return map;
}
export function compareScope(a,b,stage=null){
 const final=stage===null;
 if(final){
  for(const s of [a,b]){duration(s);exact(s.stageEntries,stages,"STAGE_ORDER");exact(s.loads,loads,"HOST_LOADS");}
 }else for(const s of [a,b])require(s.stage===stage,"STAGE_LABEL");
 const values=[a,b].map(s=>final?{result:{...s.result},produced:s.produced}:{R:s.R,produced:s.produced});
 const maps=[tags(a,values[0]),tags(b,values[1])];
 if(final)for(let i=0;i<2;i++){
  const k=JSON.stringify(["result","test_duration"]);require(maps[i].get(k)==="signed","DURATION_TAG");
  delete values[i].result.test_duration;maps[i].delete(k);
 }
 const v=compareValues(...values);
 require(v.valueMismatch===0,"VALUE_MISMATCH");
 require(maps[0].size===maps[1].size,"TAG_COUNT");
 for(const [k,t] of maps[0])require(maps[1].get(k)===t,"NUMERIC_TAG_MISMATCH");
 return {scope:stage??"final",compared:v.compared,numericPaths:maps[0].size,valueMismatch:0,typeMismatch:0};
}
export function checkFilesystem(a,b){exact(a,{},"PC3_FILESYSTEM_DELTA");exact(b,{},"C2_FILESYSTEM_DELTA");}
function main(){
 const [old,newFile,oldFs,newFs]=process.argv.slice(2);
 const read=p=>JSON.parse(readFileSync(p,"utf8"));
 checkFilesystem(read(oldFs),read(newFs));
 const scopes=[[old+".stage-4",newFile+".stage-4",stages[3],162844],[old+".stage-5",newFile+".stage-5",stages[4],77819],[old,newFile,null,77724]];
 for(const [a,b,stage,count] of scopes){
  const receipt=compareScope(read(a),read(b),stage);require(receipt.compared===count,"COORDINATE_COUNT");
  console.log("PC4-C DIRECT",JSON.stringify(receipt));
 }
 console.log("PC4-C DIRECT_PASS 318387; clock durations separately validated; filesystem deltas empty");
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{main();}catch(e){const code=/^[A-Z_]+$/.test(e.message)?e.message:"PRIVATE_COMPARISON_FAILED";console.error("PC4-C DIRECT_REJECT",code);process.exitCode=1;}
}
