// Observational only: exact candidate snapshots vs independently derived names.
// Output fixed structural coordinates and booleans, never raw report payload.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
const [oldDir,newFile,raw]=process.argv.slice(2);
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const corpus=read(raw);
for(const [n,prefixKey] of [[4,"FullReportNamePrefix"],[5,"ShortReportNamePrefix"]]){
 const old=read(join(oldDir,"stage-"+n+".json")).R.FileInfo.FileName;
 const observed=read(newFile+".stage-"+n).R.FileInfo.FileName;
 const suffix=corpus.FileNameSplitter+corpus.config.ReportNamePostfix;
 const expected=corpus.config[prefixKey]+suffix;
 console.log("S6a FILENAME EXACT OBSERVATION",JSON.stringify({stage:n,legacySuffixOnly:old===suffix,moExpected:observed===expected,distinct:old!==observed}));
 // Diagnostic only; the original strict comparator below still decides parity.
}
