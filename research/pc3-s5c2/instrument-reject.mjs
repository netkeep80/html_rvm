// Observational only: run against a temporary copy, never modify tracked source.
import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const path=process.argv[2],source=readFileSync(path,"utf8");
const anchor='function reject(diagnostic, message) {\n  throw new PC2A1Reject(diagnostic, message);\n}';
assert.equal(source.split(anchor).length,2,"exact reject hook required");
const hook=`const diagnosticSites=new Set();
function reject(diagnostic, message) {
  if(diagnostic==="ITERATOR_UNPROVEN_EFFECT"){
    // Function names and source coordinates only; never raw messages or data.
    const sites=String(new Error().stack).split("\\n").slice(2,14).map(line=>{
      const match=line.match(/at (.*?) \\(.*a1-contextual-json\\.mjs:(\\d+):(\\d+)\\)/);
      if(match)return {fn:match[1],line:Number(match[2]),column:Number(match[3])};
      const bare=line.match(/a1-contextual-json\\.mjs:(\\d+):(\\d+)/);
      return bare?{fn:"<anonymous>",line:Number(bare[1]),column:Number(bare[2])}:null;
    }).filter(Boolean);
    const key=JSON.stringify(sites);
    if(!diagnosticSites.has(key)){
      diagnosticSites.add(key);
      console.log("S5C.2 DIAGNOSTIC SITE",JSON.stringify({diagnostic,sites}));
    }
  }
  throw new PC2A1Reject(diagnostic, message);
}`;
writeFileSync(path,source.replace(anchor,hook));
