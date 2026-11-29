import test from "node:test";
import assert from "node:assert/strict";
import {runComparison} from "../research/pj-x2a/compare.mjs";
import {initialize} from "../research/pj-x2a/carrier.mjs";
test("PJ-X2a exact differential ledger",()=>{
 const r=runComparison();
 for(const c of r.reports){console.log("PJ-X2a",c.carrier,c.planned,c.executed,c.matches);for(const f of c.fixtures){if(f.init==="INIT_MISMATCH")console.log("INIT_MISMATCH",f.id,f.error,JSON.stringify(f.initial));for(const x of f.rows.filter(x=>x.status==="SUPPORTED_MISMATCH"))console.log("MISMATCH",f.id,x.ordinal,JSON.stringify(x));}}
 assert.deepEqual(r.reports.map(c=>[c.planned,c.executed,c.matches]),[[16,16,16],[46,46,46]]);
 assert.deepEqual(r.controls,{alias:true,history:true,permutation:true});assert.equal(r.pass,true);
});
test("PJ-X2a missing observation cannot pass",()=>{
 const r=runComparison((f,h)=>{const c=initialize(f,h);if(f.id==="A01"&&!h){const old=c.observe;let i=0;c.observe=()=>{const x=old();if(++i===3)delete x.G;return x}}return c});
 assert.equal(r.pass,false);assert.equal(r.reports[0].planned,16);
});
