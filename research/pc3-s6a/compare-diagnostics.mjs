// Bounded diagnostics: structural coordinates and character classes only.
// Never disclose report values, filenames, arbitrary object keys or raw payloads.
const keys=new Set(["R","result","produced","MeasValues","TotalValues","FullReport","ShortReport","Report","FileInfo","FileName","PathFolder","report","meas_count","test_duration","param11","param6","param1","param7","param12","param9","delta","sqdelta","corr","success_count"]);
export const safePath=path=>path.map(k=>Number.isSafeInteger(k)&&k>=0?k:keys.has(k)?k:"<key>");
const kind=v=>v===null?"null":Array.isArray(v)?"array":typeof v;
const charClass=c=>c===undefined?"end":/[0-9]/.test(c)?"digit":c==="-"?"minus":c==="+"?"plus":c==="."?"dot":c===";"?"semicolon":c===","?"comma":c==="\\"?"backslash":c==="/"?"slash":/\s/.test(c)?"whitespace":/[A-Za-z]/.test(c)?"letter":"other";
export function describeMismatch(a,b,path,reason){
 const d={path:safePath(path),reason,oldKind:kind(a),newKind:kind(b)};
 if(typeof a==="string"&&typeof b==="string"){
  let prefix=0;while(prefix<Math.min(a.length,b.length)&&a[prefix]===b[prefix])prefix++;
  let suffix=0;while(suffix<Math.min(a.length,b.length)-prefix&&a[a.length-1-suffix]===b[b.length-1-suffix])suffix++;
  const sep=x=>Array.from(x).filter(c=>c===";").length;
  d.string={oldLength:a.length,newLength:b.length,commonPrefix:prefix,commonSuffix:suffix,oldFirstClass:charClass(a[prefix]),newFirstClass:charClass(b[prefix]),oldSeparators:sep(a),newSeparators:sep(b),oldField:sep(a.slice(0,prefix)),newField:sep(b.slice(0,prefix))};
  // This is a classifier, not an equality normalization.
  d.string.zeroSignOnly=a!==b&&a.replace(/(^|;)-0\.000000(?=;|$)/g,(m,sep)=>sep+"0.000000")===b.replace(/(^|;)-0\.000000(?=;|$)/g,(m,sep)=>sep+"0.000000");
 }
 if(a&&b&&typeof a==="object"&&typeof b==="object"){
  d.oldKeys=Object.keys(a).length;d.newKeys=Object.keys(b).length;
 }
 return d;
}
export function compareValues(expected,observed,{limit=20}={}){
 let compared=0,valueMismatch=0;const mismatches=[];
 function fail(a,b,path,reason){valueMismatch++;if(mismatches.length<limit)mismatches.push(describeMismatch(a,b,path,reason));}
 function check(a,b,path=[]){
  compared++;
  if(kind(a)!==kind(b)){fail(a,b,path,"kind");return;}
  if(a&&typeof a==="object"){
   const ka=Object.keys(a).sort(),kb=Object.keys(b).sort();
   if(JSON.stringify(ka)!==JSON.stringify(kb)){fail(a,b,path,"keys");return;}
   for(const k of ka)check(a[k],b[k],[...path,Array.isArray(a)?Number(k):k]);
  }else if(a!==b)fail(a,b,path,"value");
 }
 check(expected,observed);return {compared,valueMismatch,mismatches};
}
