import { portError } from "./document-port-error.js";

/**
 * Copy strictly JSON-representable values without invoking toJSON/getters.
 * Reject objects which cannot be safely represented as JSON.
 * Limits prevent unbounded recursion and oversized untrusted input trees.
 *
 * This validates provider boundaries / explicit working-state exports, not
 * individual trusted in-memory operations performed by an RVM interpreter.
 */
export function cloneStrictJSON(value, { maxDepth = 128, maxNodes = 100_000, nodeBudget, textBudget } = {}) {
  // A trusted materializer may share the same finite budget across documents.
  if (nodeBudget !== undefined && (!Number.isSafeInteger(nodeBudget?.remaining) || nodeBudget.remaining < 0)) {
    throw portError("INVALID_REFERENCE", "Invalid JSON node budget");
  }
  if (textBudget !== undefined && (!Number.isSafeInteger(textBudget?.remaining) || textBudget.remaining < 0)) {
    throw portError("INVALID_REFERENCE", "Invalid JSON text budget");
  }
  function consumeText(text) {
    if (textBudget && (textBudget.remaining -= text.length) < 0) {
      throw portError("RESOURCE_LIMIT", "JSON text exceeds remaining session budget");
    }
  }
  let visited = 0;
  const active = new WeakSet();
  function clone(node, depth) {
    if (depth > maxDepth || ++visited > maxNodes || (nodeBudget && --nodeBudget.remaining < 0)) {
      throw portError("RESOURCE_LIMIT", "JSON traversal exceeds configured limits");
    }
    if (node === null || typeof node === "boolean" || typeof node === "string") {
      if (typeof node === "string") consumeText(node);
      return node;
    }
    if (typeof node === "number") {
      if (!Number.isFinite(node)) {
        throw portError("INVALID_REFERENCE", "JSON number must be finite");
      }
      return node;
    }
    if (typeof node !== "object") {
      throw portError("INVALID_REFERENCE", "Value is outside the strict JSON domain");
    }
    const isArray = Array.isArray(node);
    const prototype = Object.getPrototypeOf(node);
    if (isArray ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) {
      throw portError("INVALID_REFERENCE", "Non-JSON object prototype");
    }
    if (active.has(node)) {
      throw portError("INVALID_REFERENCE", "Cyclic JSON value");
    }
    active.add(node);
    try {
      const keys = Reflect.ownKeys(node);
      if (isArray) {
        if (node.length > maxNodes || (nodeBudget && node.length > nodeBudget.remaining)) {
          throw portError("RESOURCE_LIMIT", "JSON array exceeds configured size limit");
        }
        if (keys.length !== node.length + 1) {
          throw portError("INVALID_REFERENCE", "Sparse or non-JSON array properties");
        }
        const out = new Array(node.length);
        for (let index = 0; index < node.length; index++) {
          const descriptor = Object.getOwnPropertyDescriptor(node, String(index));
          if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, "value")) {
            throw portError("INVALID_REFERENCE", "Sparse or accessor-backed JSON array");
          }
          out[index] = clone(descriptor.value, depth + 1);
        }
        if (keys.some(key => typeof key !== "string" || (key !== "length" && !/^(0|[1-9][0-9]*)$/.test(key)))) {
          throw portError("INVALID_REFERENCE", "Invalid JSON array property");
        }
        return out;
      }
      if (nodeBudget && keys.length > nodeBudget.remaining) {
        throw portError("RESOURCE_LIMIT", "JSON object exceeds remaining session budget");
      }
      const out = {};
      for (const key of keys) {
        if (typeof key !== "string") {
          throw portError("INVALID_REFERENCE", "JSON object has a symbol key");
        }
        const descriptor = Object.getOwnPropertyDescriptor(node, key);
        if (!descriptor.enumerable || !Object.hasOwn(descriptor, "value")) {
          throw portError("INVALID_REFERENCE", "Non-data or non-enumerable JSON property");
        }
        consumeText(key);
        Object.defineProperty(out, key, {
          value: clone(descriptor.value, depth + 1),
          writable: true,
          enumerable: true,
          configurable: true
        });
      }
      return out;
    } finally {
      active.delete(node);
    }
  }
  return clone(value, 0);
}

export function requireDocumentId(id) {
  if (typeof id !== "string" || id.length === 0 || id.length > 1024 || id.includes("\0")) {
    throw portError("INVALID_REFERENCE", "Invalid documentId");
  }
  return id;
}

// The existing source occurrence scan also guards raw-code admission. Parse
// once, retain the original text to detect duplicate decoded keys before return.
// A trusted numeric reviver can preserve number-token metadata, not change keys.
export function parseJSONSource(text,{ranges=false,maxNodes=100000,reviver}={}){
 if(typeof text!=="string")throw Error("No Natural JSON source");
 const value=JSON.parse(text,reviver);
 let i=0,visited=0;const out=[];
 const ws=()=>{while(/\s/.test(text[i]??"")&&i<text.length)i++};
 function str(){const start=i++;while(i<text.length){const c=text[i++];if(c==="\\")i++;else if(c==='"')return JSON.parse(text.slice(start,i))}throw Error("Invalid string")}
 function visit(path,start,depth=0){if(depth>128||++visited>maxNodes)throw Error("Source range limit");ws();const valueStart=i,rec=ranges?{path,start:start??i,valueStart,end:null}:null;if(rec)out.push(rec);
  if(text[i]==="{"){i++;ws();const seen=new Set();if(text[i]!=="}"){while(true){ws();const kstart=i,k=str();if(seen.has(k))throw Error("Duplicate source key: "+k);seen.add(k);ws();i++;visit(ranges?[...path,k]:null,kstart,depth+1);ws();if(text[i]!==",")break;i++}}i++}
  else if(text[i]==="["){i++;ws();let n=0;if(text[i]!=="]"){while(true){visit(ranges?[...path,n++]:null,undefined,depth+1);ws();if(text[i]!==",")break;i++}}i++}
  else if(text[i]==='"')str();else while(i<text.length&&!/[\s,\]}]/.test(text[i]))i++;
  if(rec)rec.end=i;
 }
 visit(ranges?[]:null);return {value,ranges:out};
}
export function sourceRanges(text){return parseJSONSource(text,{ranges:true}).ranges}
