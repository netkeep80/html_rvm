import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
const [oldDir,newFile,newFs]=process.argv.slice(2);
const read=p=>JSON.parse(readFileSync(p,"utf8"));
function durationCheck(result,times){
 assert.equal(times.length,2);assert.ok(times.every(Number.isSafeInteger));
 assert.ok(times[1]>=times[0]);assert.equal(result.test_duration,times[1]-times[0]);
 assert.ok(Number.isSafeInteger(result.test_duration));
}
function compare(oldPath,newPath,final=false){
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
 }else assert.equal(actual.stage,parsed.stage);
 let compared=0,valueMismatch=0,typeMismatch=0,ambiguous=0;
 function check(a,b,path=[]){
   compared++;
   if(typeof a!==typeof b||Array.isArray(a)!==Array.isArray(b)||(a===null)!==(b===null)){valueMismatch++;return;}
   if(a&&typeof a==="object"){
     const ka=Object.keys(a).sort(),kb=Object.keys(b).sort();
     if(JSON.stringify(ka)!==JSON.stringify(kb)){valueMismatch++;return;}
     for(const k of ka)check(a[k],b[k],[...path,Array.isArray(a)?Number(k):k]);
   }else if(a!==b)valueMismatch++;
 }
 check(expected,observed);
 for(const [k,t] of oldTags){
   const v=newTags.get(k);
   if(t==="integer-nonnegative"){ambiguous++;if(v!=="signed"&&v!=="unsigned")typeMismatch++;}
   else if(v!==t)typeMismatch++;
 }
 for(const k of newTags.keys())if(!oldTags.has(k))typeMismatch++;
 console.log("S6a COMPARISON",JSON.stringify({scope:final?"final":parsed.stage,compared,valueMismatch,typeMismatch,oldNumericPaths:oldTags.size,newNumericPaths:newTags.size,nonnegativeIntegerAmbiguity:ambiguous,oldSha256:createHash("sha256").update(raw).digest("hex")}));
 assert.equal(valueMismatch,0);assert.equal(typeMismatch,0);
}
try{
 const stages=["#/CalculateMeanValues","#/CalculateTotalValues","#/PrepareFullReport","#/SaveFullReport2","#/SaveShortReport2"];
 assert.deepEqual(read(join(oldDir,"trace.json")).stages,stages);
 assert.deepEqual(read(newFile).stageEntries,stages);
 assert.deepEqual(read(join(oldDir,"fs-delta.json")),{});assert.deepEqual(read(newFs),{});
 compare(join(oldDir,"stage-4.json"),newFile+".stage-4");
 compare(join(oldDir,"stage-5.json"),newFile+".stage-5");
 compare(join(oldDir,"result.json"),newFile,true);
 console.log("S6a FULL PERFORMANCE PARITY EXACT SCOPED; actual duration validated separately; final filesystem delta only");
}catch(e){
 console.error("S6a COMPARISON FAILED",JSON.stringify({diagnostic:e.code??e.name,stack:String(e.stack).split("\n").filter(l=>l.trim().startsWith("at ")).slice(0,4)}));
 process.exitCode=1;
}
