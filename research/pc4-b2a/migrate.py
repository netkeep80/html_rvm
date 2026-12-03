#!/usr/bin/env python3
"""Finite, pinned source authoring migration; not an interpreter or runtime lowering."""
import hashlib
import json
from pathlib import Path
import sys

class NumberToken(str):
    pass

def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate decoded key")
        result[key] = value
    return result

def bad_constant(_):
    raise ValueError("non-JSON numeric constant")

def read_value(raw):
    return json.loads(raw, object_pairs_hook=unique_object, parse_int=NumberToken,
                      parse_float=NumberToken, parse_constant=bad_constant)

def minify(value):
    if isinstance(value, NumberToken):
        return str(value)
    if isinstance(value, list):
        return "[" + ",".join(map(minify, value)) + "]"
    if isinstance(value, dict):
        return "{" + ",".join(minify(k) + ":" + minify(v) for k, v in value.items()) + "}"
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)

def encoded(value):
    return minify(value).encode("utf-8")

def source_part(value, file):
    return {k: v for k, v in value.items() if k != "MeasProcessed"} if file == "#.json" else value

def measured_sites(value, file, path=()):
    if isinstance(value, list):
        for i, child in enumerate(value):
            yield from measured_sites(child, file, path + (i,))
    elif isinstance(value, dict):
        for k, child in value.items():
            if file == "#.json" and not path and k == "MeasProcessed":
                continue
            if (k in ("$obj", "$rel", "$sub") and "$rel" in value and
                isinstance(child, dict) and list(child) == ["$ref"] and
                type(child["$ref"]) is str):
                yield (path, k, child["$ref"])
            else:
                yield from measured_sites(child, file, path + (k,))

def locate(root, path):
    for k in path:
        root = root[k]
    return root

def transform(value, file, groups, inverse=False, path=()):
    if isinstance(value, list):
        return [transform(v, file, groups, inverse, path + (i,)) for i, v in enumerate(value)]
    if not isinstance(value, dict):
        return value
    out = {}
    changes = groups.get(path, {})
    for k, v in value.items():
        if file == "#.json" and not path and k == "MeasProcessed":
            out[k] = v
        elif not inverse and k in changes:
            assert v == {"$ref": changes[k]} and k + "ref" not in value
            out[k + "ref"] = changes[k]
        elif inverse and k.endswith("ref") and k[:-3] in changes:
            assert v == changes[k[:-3]] and k[:-3] not in value
            out[k[:-3]] = {"$ref": v}
        else:
            out[k] = transform(v, file, groups, inverse, path + (k,))
    return out

def apply_edits(value, edits, inverse=False):
    for path, old, new in (reversed(edits) if inverse else edits):
        owner = locate(value, path[:-1])
        assert owner[path[-1]] == (new if inverse else old)
        owner[path[-1]] = old if inverse else new

def main():
    source, dest = map(Path, sys.argv[1:3])
    manifest = json.loads(Path(__file__).with_name("manifest.json").read_text())
    assert manifest["profile"] == "role-forms-v1"
    dest.mkdir(parents=True, exist_ok=False)
    receipts = []
    for entry in manifest["files"]:
        file = entry["file"]
        raw = (source / file).read_bytes()
        assert hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest() == entry["blob"]
        root = read_value(raw)
        sites = [(tuple(p), k, a) for p, k, a in entry["sites"]]
        assert len(set(sites)) == len(sites)
        assert set(sites) == set(measured_sites(root, file)), file
        groups = {}
        for path, key, address in sites:
            groups.setdefault(path, {})[key] = address
        old_source = encoded(source_part(root, file))
        old_data = encoded(root["MeasProcessed"]) if file == "#.json" else b""
        new = transform(root, file, groups)
        apply_edits(new, entry["edits"])
        new_source = encoded(source_part(new, file))
        new_data = encoded(new["MeasProcessed"]) if file == "#.json" else b""
        assert old_data == new_data
        assert (len(old_source), len(new_source), len(old_data)) == (entry["oldBytes"], entry["newBytes"], entry["dataBytes"]), file
        payload = encoded(new)
        # Reparse and undo only the explicitly frozen changes. Exact finite
        # lexical canonical roundtrip detects unrelated data/code alterations.
        check = read_value(payload)
        apply_edits(check, entry["edits"], inverse=True)
        recovered = transform(check, file, groups, inverse=True)
        assert encoded(recovered) == encoded(root), file
        (dest / file).write_bytes(payload)
        receipts.append({"file": file, "sites": len(sites), "oldBytes": len(old_source),
                         "newBytes": len(new_source), "dataBytes": len(old_data),
                         "dataExact": old_data == new_data, "inverseExact": True,
                         "newSha256": hashlib.sha256(payload).hexdigest()})
    assert sum(x["sites"] for x in receipts) == 293
    print("PC4-B2a MIGRATION", json.dumps(receipts, separators=(",", ":")))
    print("PC4-B2a SOURCE_SUPPORT_BYTES", sum(x["oldBytes"] for x in receipts), sum(x["newBytes"] for x in receipts))

if __name__ == "__main__":
    main()
