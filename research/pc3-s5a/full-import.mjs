// Full-corpus witness; private source values never printed.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import {cloneJSON,validateMOState} from "../../src/mo-core.js";
import {embedPlainJSONCompact,projectPlainJSONIndexed,SequentialMOAllocator} from "../../src/mo-json.js";
try {
  const start=performance.now(),source=JSON.parse(readFileSync(process.argv[2],"utf8"));
  const parsed=performance.now();
  const {state,root,receipt}=embedPlainJSONCompact(source,{allocator:new SequentialMOAllocator({nodePrefix:"j1srcN:",relationPrefix:"j1srcP:"})});
  const imported=performance.now();
  assert.equal(state.nodes.size,341743);assert.equal(state.relations.size,341742);
  assert.equal(state.used.N.size,state.nodes.size);assert.equal(state.used.P.size,state.relations.size);
  assert.equal(receipt.inputActions,683486);assert.equal(receipt.committed,683486);
  assert.equal(receipt.rejectedAt,null);assert.deepEqual(state.roots,[root]);
  assert.equal(root.id,"j1srcN:1");validateMOState(state);
  const projected=projectPlainJSONIndexed(state,root);
  assert.deepEqual(projected,cloneJSON(source));
  const finished=performance.now();
  console.log("PC3-S5A A10 FULL IMPORT EXACT",JSON.stringify({
    N:state.nodes.size,P:state.relations.size,actions:receipt.committed,
    parseMs:Math.round(parsed-start),importMs:Math.round(imported-parsed),
    validateProjectCompareMs:Math.round(finished-imported),
    totalMs:Math.round(finished-start),maxRSSKiB:process.resourceUsage().maxRSS,
    referenceFull:"NOT_RUN",node:process.version
  }));
} catch(e) {
  // Avoid printing assertion actual/expected or untrusted corpus values.
  console.error("PC3-S5A A10 FAILED",e?.diagnostic??e?.code??e?.name??"UNKNOWN");
  process.exitCode=1;
}
