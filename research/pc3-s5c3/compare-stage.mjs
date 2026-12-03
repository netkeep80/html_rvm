import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const hash=s=>createHash("sha256").update(s).digest("hex");
try{
 const marker=Symbol("numeric"),raw=readFileSync(process.argv[2],"utf8");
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
 assert.equal(parsed.stage,"#/PrepareFullReport");assert.deepEqual(Object.keys(parsed.produced).sort(),["FullReport","MeasValues","TotalValues"]);
 const expected=unwrap({R:parsed.R,produced:parsed.produced});
 const actual=JSON.parse(readFileSync(process.argv[3],"utf8"));
 assert.equal(actual.stage,parsed.stage);
 assert.ok(expected.R&&typeof expected.R==="object");
 assert.equal(expected.produced.MeasValues.length,1000);
 assert.equal(expected.produced.FullReport.length,1002);
 assert.equal(Object.keys(expected.produced.TotalValues).length,6);
 const newTags=new Map(actual.tags);assert.equal(newTags.size,actual.tags.length);
 let valueMismatch=0,typeMismatch=0,compared=0,nonnegativeIntegerAmbiguity=0;
 function check(a,b,path=[]){
   compared++;
   if(typeof a!==typeof b||Array.isArray(a)!==Array.isArray(b)||(a===null)!==(b===null)){valueMismatch++;return;}
   if(a&&typeof a==="object"){
     const ka=Object.keys(a).sort(),kb=Object.keys(b).sort();
     if(JSON.stringify(ka)!==JSON.stringify(kb)){valueMismatch++;return;}
     for(const k of ka)check(a[k],b[k],[...path,Array.isArray(a)?Number(k):k]);
   }else if(a!==b)valueMismatch++;
 }
 check(expected,{R:actual.R,produced:actual.produced});
 for(const [path,tag] of oldTags){
   const next=newTags.get(path);
   if(tag==="integer-nonnegative"){
     nonnegativeIntegerAmbiguity++;
     if(next!=="signed"&&next!=="unsigned")typeMismatch++;
   }else if(next!==tag)typeMismatch++;
 }
 for(const key of newTags.keys())if(!oldTags.has(key))typeMismatch++;
 console.log("S5C.3 STAGE COMPARISON",JSON.stringify({rows:expected.produced.MeasValues.length,fullReportRows:expected.produced.FullReport.length,totalKeys:Object.keys(expected.produced.TotalValues).length,compared,valueMismatch,typeMismatch,oldNumericPaths:oldTags.size,newNumericPaths:newTags.size,nonnegativeIntegerAmbiguity,oldSnapshotSha256:hash(raw),scope:"exact JSON values and lexical numeric classes; signed-positive vs unsigned unavailable in old JSON serialization"}));
 if(valueMismatch||typeMismatch){console.log("S5C.3 STAGE PARITY BLOCK");process.exitCode=1;}
 else console.log("S5C.3 STAGE PARITY EXACT SCOPED");
}catch(e){
 console.error("S5C.3 STAGE COMPARISON FAILED",JSON.stringify({diagnostic:e.diagnostic??e.code??e.name,stack:String(e.stack).split("\n").filter(l=>l.trim().startsWith("at ")).slice(0,4)}));
 process.exitCode=1;
}
