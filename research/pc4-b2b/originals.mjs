import assert from "node:assert/strict";
import {join} from "node:path";
import {manifest,textProfile,readPinned,sites,pair} from "./paired.mjs";
const dir=process.argv[2];assert.ok(dir);
const rows=manifest.originals.map(([file,sha,bytes])=>{
 const raw=readPinned(join(dir,file),sha),parsed=JSON.parse(raw);
 assert.deepEqual(sites(parsed),[]);assert.equal(Buffer.byteLength(JSON.stringify(parsed)),bytes);
 return {file,raw,bytes};
});
const version=rows.find(x=>x.file==="version.json").raw;
for(const {file,raw,bytes} of rows){
 const r=pair(raw,raw,{s6bProfile:textProfile},{rawSource:true,rawRegistry:{"version.json":version}});
 const resultKind=r.result===null?"null":Array.isArray(r.result)?"array":typeof r.result;
 console.log("PC4-B2b ORIGINAL_PAIR",JSON.stringify({file,bytes,diagnostic:r.diagnostic,resultKind,committed:r.committedTrace.length>0,hostLoads:r.attemptedTrace.filter(e=>e.op==="host.load").map(e=>[e.name,e.status]),scope:file.includes(".rose.")||file.endsWith(".rose.json")?"RAW_ROSE_NOT_ADMISSION":file==="version.json"?"LEGACY_METADATA_NOT_EMULATED":"RAW_OBSERVATION_ONLY"}));
}
assert.equal(rows.reduce((n,r)=>n+r.bytes,0),1535);
console.log("PC4-B2b ORIGINAL_PAIR_PASS 8/8; zero rewrites; equal rejection is not legacy parity");
