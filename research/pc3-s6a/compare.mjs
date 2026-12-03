import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {compareFilenameD01,safePath} from "./compare-diagnostics.mjs";
const [oldDir,newFile,newFs,corpusPath]=process.argv.slice(2);
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const corpus=read(corpusPath);
function durationCheck(result,times){
 assert.equal(times.length,2);assert.ok(times.every(Number.isSafeInteger));
 assert.ok(times[1]>=times[0]);assert.equal(result.test_duration,times[1]-times[0]);
 assert.ok(Number.isSafeInteger(result.test_duration));
}
function compare(oldPath,newPath,stage=null){
 const final=stage===null;
 const marker=Symbol("numeric"),raw=readFileSync(oldPath,"utf8");
 const parsed=JSON.parse(raw,(_k,v,c)=>{
   if(typeof v!=="number")return v;
   assert.ok(c?.source);
   const token=c.source;
   const tag=/[.eE]/.test(token)?(Object.is(v,-0)?"float:-0":"float"):token.startsWith("-")?"signed":"integer-nonnegative";
   return {[marker]:true,value:v,tag};
 });
 const oldTags=new Map();
 function unwrap(v,path=[]){
   if(v&&typeof v==="object"&&v[marker]){oldTags.set(JSON.stringify(path),v.tag);return v.value===0?0:v.value;}
   if(Array.isArray(v))return v.map((x,i)=>unwrap(x,[...path,i]));
   if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,unwrap(x,[...path,k])]));
   return v;
 }
 const actual=read(newPath);
 const expected=unwrap(final?{result:parsed.result,produced:parsed.produced}:{R:parsed.R,produced:parsed.produced});
 const observed=final?{result:actual.result,produced:actual.produced}:{R:actual.R,produced:actual.produced};
 const newTags=new Map(actual.tags);assert.equal(newTags.size,actual.tags.length);
 if(final){
   const times=readFileSync(join(oldDir,"clock.jsonl"),"utf8").trim().split("\n").map(x=>JSON.parse(x));
   durationCheck(expected.result,times);durationCheck(actual.result,actual.times);
   const k=JSON.stringify(["result","test_duration"]);
   assert.ok(["signed","integer-nonnegative"].includes(oldTags.get(k)));assert.equal(newTags.get(k),"signed");
   delete expected.result.test_duration;delete observed.result.test_duration;oldTags.delete(k);newTags.delete(k);
   assert.deepEqual(read(oldPath).db,[["get","performance","attempt"],["get","performance","ok"],["get","#","attempt"],["get","#","ok"]]);
   assert.deepEqual(actual.loads,[["performance","OK"],["#","OK"]]);
 }else {assert.equal(actual.stage,stage);assert.equal(parsed.stage,stage);}
 const verdict=compareFilenameD01(expected,observed,stage,corpus);
 const {compared,valueMismatch,mismatches}=verdict.raw;
 let typeMismatch=0,ambiguous=0;const typeMismatches=[];
 const typeFail=(k,t,v)=>{typeMismatch++;if(typeMismatches.length<20)typeMismatches.push({path:safePath(JSON.parse(k)),oldTag:t??null,newTag:v??null});};
 for(const [k,t] of oldTags){
   const v=newTags.get(k);
   if(t==="integer-nonnegative"){ambiguous++;if(v!=="signed"&&v!=="unsigned")typeFail(k,t,v);}
   else if(v!==t)typeFail(k,t,v);
 }
 for(const k of newTags.keys())if(!oldTags.has(k))typeFail(k,null,newTags.get(k));
 console.log("S6a COMPARISON",JSON.stringify({scope:final?"final":parsed.stage,compared,valueMismatch,typeMismatch,oldNumericPaths:oldTags.size,newNumericPaths:newTags.size,nonnegativeIntegerAmbiguity:ambiguous,oldSha256:createHash("sha256").update(raw).digest("hex")}));
 if(valueMismatch||typeMismatch)console.log("S6a MISMATCH COORDINATES",JSON.stringify({scope:final?"final":parsed.stage,mismatches,typeMismatches}));
 console.log("S6a D01 CLASSIFICATION",JSON.stringify({scope:final?"final":stage,rawExact:valueMismatch===0,classified:verdict.classified,unexplained:verdict.unexplained,correctedReferenceExact:final?null:verdict.corrected?.valueMismatch===0,authorAcceptance:"PENDING"}));
 return verdict.unexplained===0&&typeMismatch===0&&verdict.classified===(final?0:1);
}
try{
 const stages=["#/CalculateMeanValues","#/CalculateTotalValues","#/PrepareFullReport","#/SaveFullReport2","#/SaveShortReport2"];
 assert.deepEqual(read(join(oldDir,"trace.json")).stages,stages);
 assert.deepEqual(read(newFile).stageEntries,stages);
 assert.deepEqual(read(join(oldDir,"fs-delta.json")),{});assert.deepEqual(read(newFs),{});
 const checks=[["stage-4.json",newFile+".stage-4",stages[3]],["stage-5.json",newFile+".stage-5",stages[4]],["result.json",newFile,null]];
 const verdicts=checks.map(([name,file,stage])=>{
   try{return compare(join(oldDir,name),file,stage);}
   catch(e){console.error("S6a SCOPE CHECK FAILED",JSON.stringify({scope:name,diagnostic:e.code??e.name,stack:String(e.stack).split("\n").filter(l=>l.trim().startsWith("at ")).slice(0,4)}));return false;}
 });
 assert.ok(verdicts.every(Boolean),"unexpected mismatch or missing frozen D01 evidence");
 console.log("S6a D01 SCOPED TECHNICAL CANDIDATE PASS; raw historical equality RED (two filename values); corrected reference exact; AUTHOR_ACCEPTANCE PENDING; actual duration validated separately; final filesystem delta only");
}catch(e){
 console.error("S6a COMPARISON FAILED",JSON.stringify({diagnostic:e.code??e.name,stack:String(e.stack).split("\n").filter(l=>l.trim().startsWith("at ")).slice(0,4)}));
 process.exitCode=1;
}
