import test from "node:test";
import assert from "node:assert/strict";
import {compareValues,describeMismatch,safePath,compareFilenameD01} from "../research/pc3-s6a/compare-diagnostics.mjs";
test("S6a comparator preserves exact equality including array order",()=>{
 assert.deepEqual(compareValues({R:[1,2],produced:{}},{produced:{},R:[1,2]}),{compared:5,valueMismatch:0,mismatches:[]});
 assert.equal(compareValues([1,2],[2,1]).valueMismatch,2);
});
test("S6a comparator reports exact mismatch coordinate without private values",()=>{
 const a={R:{Report:["a;private-value;7"]}},b={R:{Report:["a;private-difference;7"]}};
 const c=compareValues(a,b);assert.equal(c.valueMismatch,1);
 assert.deepEqual(c.mismatches[0].path,["R","Report",0]);
 assert.equal(c.mismatches[0].string.oldField,1);
 assert.ok(!JSON.stringify(c).includes("private"));
 assert.deepEqual(safePath(["R","private-key",2]),["R","<key>",2]);
});
test("S6a comparator never normalizes signed-zero CSV strings",()=>{
 for(const [a,b] of [["-0.000000;7","0.000000;7"],["x;-0.000000","x;0.000000"]]){
  const c=compareValues(a,b);assert.equal(c.valueMismatch,1);
  assert.equal(c.mismatches[0].string.zeroSignOnly,true);
 }
 assert.equal(describeMismatch("-1.000000","1.000000",[],"value").string.zeroSignOnly,false);
});
test("S6a comparator caps disclosed mismatch coordinates, not counts",()=>{
 const a=Array(40).fill(1),b=Array(40).fill(2);
 const c=compareValues(a,b,{limit:3});assert.equal(c.compared,41);assert.equal(c.valueMismatch,40);assert.equal(c.mismatches.length,3);
 assert.equal(compareValues({a:1},{b:1}).valueMismatch,1);
 assert.equal(compareValues(null,[]).valueMismatch,1);
});

const corpus={config:{FullReportNamePrefix:"full",ShortReportNamePrefix:"short",ReportNamePostfix:"csv"},FileNameSplitter:"."};
const sample=(name,csv="a;b")=>({R:{FileInfo:{FileName:name,PathFolder:"."},Report:[csv]},produced:{FullReport:[[1,2]]}});
test("S6a D01 full and short names are separately derived; raw RED is retained",()=>{
 for(const [stage,name] of [["#/SaveFullReport2","full.csv"],["#/SaveShortReport2","short.csv"]]){
  const a=sample(".csv"),b=sample(name),before=JSON.stringify(a);
  const c=compareFilenameD01(a,b,stage,corpus);
  assert.equal(c.raw.valueMismatch,1);assert.equal(c.classified,1);assert.equal(c.unexplained,0);
  assert.equal(c.corrected.valueMismatch,0);assert.equal(c.corrected.compared,c.raw.compared);
  assert.equal(JSON.stringify(a),before);
 }
});
test("S6a D01 refuses wrong prefixes and arbitrary legacy values",()=>{
 for(const [oldName,newName] of [[".csv","wrong.csv"],["other.csv","full.csv"],[".csv","short.csv"]]){
  const c=compareFilenameD01(sample(oldName),sample(newName),"#/SaveFullReport2",corpus);
  assert.equal(c.classified,0);assert.equal(c.unexplained,1);
 }
});
test("S6a D01 refuses additional CSV or produced data mismatch",()=>{
 for(const b of [sample("full.csv","changed"),{...sample("full.csv"),produced:{FullReport:[[2,1]]}}]){
  const c=compareFilenameD01(sample(".csv"),b,"#/SaveFullReport2",corpus);
  assert.equal(c.classified,0);assert.ok(c.unexplained>1);
 }
});
test("S6a D01 never applies to final result or a different stage",()=>{
 for(const stage of [null,"#/PrepareFullReport"]){
  const c=compareFilenameD01(sample(".csv"),sample("full.csv"),stage,corpus);
  assert.equal(c.classified,0);assert.equal(c.unexplained,1);
 }
});
test("S6a D01 refuses missing corpus config, missing fields, and identical names",()=>{
 assert.equal(compareFilenameD01(sample(".csv"),sample("full.csv"),"#/SaveFullReport2",{}).classified,0);
 const b=sample("full.csv");delete b.R.FileInfo.FileName;
 assert.equal(compareFilenameD01(sample(".csv"),b,"#/SaveFullReport2",corpus).classified,0);
 assert.equal(compareFilenameD01(sample("full.csv"),sample("full.csv"),"#/SaveFullReport2",corpus).classified,0);
});
