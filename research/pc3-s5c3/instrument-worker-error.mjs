import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
const path=process.argv[2],source=readFileSync(path,"utf8");
const anchor='worker.on("error",()=>void finish("EXECUTION_WORKER_FAILED"));';
assert.equal(source.split(anchor).length,2);
const replacement='worker.on("error",error=>{const code=typeof error?.code==="string"&&/^ERR_[A-Z0-9_]+$/.test(error.code)?error.code:"UNKNOWN";console.error("S5C.3 WORKER ERROR CODE",code);void finish("EXECUTION_WORKER_FAILED");});';
writeFileSync(path,source.replace(anchor,replacement));
