import test from "node:test";
import assert from "node:assert/strict";
import {runControl} from "../research/pc3-s5b2c/driver.mjs";
test("S5B2c P01 bounded historical fragment cold/warm/late rollback exact reference",()=>{
  const result=runControl();
  assert.equal(result.comparisons,3);
  assert.ok(result.warm.mo.baselineReads>0);assert.ok(result.rollback.mo.baselineReads>0);
});
