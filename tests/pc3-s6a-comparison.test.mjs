import test from "node:test";
import assert from "node:assert/strict";
import {compareValues,describeMismatch,safePath} from "../research/pc3-s6a/compare-diagnostics.mjs";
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
