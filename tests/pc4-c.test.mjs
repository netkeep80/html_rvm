import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {compareScope,checkFilesystem} from "../research/pc4-c/direct.mjs";
import {createUnifiedSession} from "../site/unified-session.js";
import {createPC3S3Session,snapshotPC2A1Session,executePC3S4DeadlineCore} from "../research/pc2/a1-contextual-json.mjs";
// Fixed research examples: no source/editor/session adoption, no hidden lowering.
function comparePC4Examples(){
 const wrap=a=>({$ref:a}),literal={A:7,$obj:wrap("$ent/A"),$rel:"="};
 const examples=[
  ["B39","all roles",{A:7,k:"=",$obj:wrap("$ent/A"),$rel:wrap("$ent/k"),$sub:wrap("$rel/out")},{A:7,k:"=",$objref:"$ent/A",$relref:"$ent/k",$subref:"$rel/out"}],
  ["B01","caller",{body:11,$rel:[{body:22,$rel:wrap("$ent/body")}]},{body:11,$rel:[{body:22,$relref:"$ent/body"}]}],
  ["B02","child",{body:11,$rel:[{body:22,$rel:"$ent/body"}]},{body:11,$rel:[{body:22,$rel:"$ent/body"}]}],
  ["B40","literal descriptor",literal,literal],
  ["B20","conflict",{$obj:null,$objref:null,$rel:null,$relref:null,$sub:null,$subref:null},{$obj:null,$objref:null,$rel:null,$relref:null,$sub:null,$subref:null}]
 ];
 function run(source,c2){
  const input=createPC3S3Session(source),before=snapshotPC2A1Session(input);
  const out=executePC3S4DeadlineCore(input,c2?{pc4Profile:"role-forms-v1"}:{});
  if(snapshotPC2A1Session(input)!==before||out.diagnostic&&(out.session!==input||out.committedTrace.length))throw Error("PC4_EXAMPLE_ATOMICITY");
  return {profile:c2?"C2 role-forms-v1":"C0 PC3 default (current core)",source,
   sourceBytes:new TextEncoder().encode(JSON.stringify(source)).length,result:out.result,diagnostic:out.diagnostic,
   committedEvents:out.committedTrace.length,attemptedEvents:out.attemptedTrace.length};
 }
 return examples.map(([id,meaning,a,b])=>({id,meaning,C0:run(a,false),C2:run(b,true)}));
}

const stage="#/SaveFullReport2";
const sample=()=>({stage,R:{value:7},produced:{x:[1]},tags:[['["R","value"]',"signed"],['["produced","x",0]',"unsigned"]]});
test("PC4-C direct exact and order-independent tags",()=>{
 const a=sample(),b=sample();b.tags.reverse();assert.equal(compareScope(a,b,stage).numericPaths,2);
});
test("PC4-C rejects value mismatch without payload",()=>{
 const a=sample(),b=sample();b.R.value=8;assert.throws(()=>compareScope(a,b,stage),/^Error: VALUE_MISMATCH$/);
});
test("PC4-C rejects numeric class mismatch",()=>{
 const a=sample(),b=sample();b.tags[0][1]="float";assert.throws(()=>compareScope(a,b,stage),/NUMERIC_TAG_MISMATCH/);
});
test("PC4-C rejects missing and duplicate numeric coordinates",()=>{
 const a=sample(),b=sample();b.tags.pop();assert.throws(()=>compareScope(a,b,stage),/MISSING_NUMERIC_TAG/);
 b.tags.push(b.tags[0]);assert.throws(()=>compareScope(a,b,stage),/DUPLICATE_TAG/);
});
const final=duration=>({result:{test_duration:duration},produced:{},tags:[['["result","test_duration"]',"signed"]],times:[100,100+duration],loads:[["performance","OK"],["#","OK"]],stageEntries:["#/CalculateMeanValues","#/CalculateTotalValues","#/PrepareFullReport","#/SaveFullReport2","#/SaveShortReport2"]});
test("PC4-C only separately valid duration is excluded",()=>{
 assert.equal(compareScope(final(1),final(3)).valueMismatch,0);
 const b=final(3);b.times[1]++;assert.throws(()=>compareScope(final(1),b),/DURATION_INVALID/);
});
test("PC4-C rejects filesystem effects",()=>{
 checkFilesystem({},{});assert.throws(()=>checkFilesystem({},{"private":1}),/C2_FILESYSTEM_DELTA/);
});
test("PC4-C historical actual fixed comparison oracle and unchanged C2 editor",()=>{
 const before=createUnifiedSession('{"a":1}'),exact=before.lossless(),rows=comparePC4Examples();
 const fixtures=JSON.parse(readFileSync(new URL("../research/pc4-b1/fixtures.json",import.meta.url),"utf8"));
 assert.equal(rows.length,5);
 for(const row of rows){
  const f=fixtures.find(x=>x.id===row.id);
  if(row.id!=="B40")assert.deepEqual(row.C2.source,f.source);
  assert.deepEqual(row.C2.result,f.result??null);assert.equal(row.C2.diagnostic,f.diagnostic??null);
 }
 const [a,b,c,d,e]=rows;
 assert.deepEqual(a.C0.result,a.C2.result);assert.equal(a.C0.sourceBytes-a.C2.sourceBytes,18);
 assert.equal(b.C0.result,11);assert.equal(c.C0.result,22);assert.equal(d.C0.result,7);
 assert.equal(e.C2.committedEvents,0);assert.equal(before.lossless(),exact);
 assert.deepEqual(comparePC4Examples(),rows);
});
