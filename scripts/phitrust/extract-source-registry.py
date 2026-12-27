"""Static evidence for two pinned registry shapes. Never import or execute target code."""
import argparse
import ast
import hashlib
import json
from pathlib import Path

TARGETS = {
    "agentora": ("MichaelWave369/Agentora", "server/app/services/tools/registry.py", "native-tool"),
    "phios": ("MichaelWave369/PhiOS", "phios/mcp/server.py", "mcp-server"),
}

def need(condition, message):
    if not condition:
        raise ValueError(message)

def extract_native(tree):
    cls, = [n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == "ToolRegistry"]
    init, = [n for n in cls.body if isinstance(n, ast.FunctionDef) and n.name == "__init__"]
    declarations = [n.value for n in init.body if isinstance(n, ast.AnnAssign)
                    and ast.unparse(n.target) == "self._tools"]
    need(len(declarations) == 1 and isinstance(declarations[0], ast.Dict), "Unsupported registry shape")
    rows = []
    for key, node in zip(declarations[0].keys, declarations[0].values):
        need(isinstance(node, ast.Call) and isinstance(node.func, ast.Name)
             and node.func.id == "ToolSpec" and len(node.args) == 4 and not node.keywords, "Dynamic ToolSpec")
        name, schema, permission = [ast.literal_eval(v) for v in node.args[:3]]
        need(ast.literal_eval(key) == name and isinstance(name, str) and isinstance(schema, dict)
             and all(isinstance(k, str) and isinstance(v, str) for k,v in schema.items())
             and isinstance(permission, str), "Malformed declaration")
        rows.append({"name": name, "schema": schema, "permission": permission,
                     "line": node.lineno})
    return rows

def extract_mcp(tree):
    factory, = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "create_mcp_server"]
    rows = []
    for n in ast.walk(factory):
        if not isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
            continue
        for d in n.decorator_list:
            if not isinstance(d, ast.Call) or ast.unparse(d.func) != "server.tool":
                continue
            need(not d.args and len(d.keywords) == 1 and d.keywords[0].arg == "name", "Unsupported decorator")
            name = ast.literal_eval(d.keywords[0].value)
            need(isinstance(name, str) and not n.args.posonlyargs and not n.args.vararg
                 and not n.args.kwarg and not n.args.kwonlyargs, "Unsupported signature")
            required = len(n.args.args) - len(n.args.defaults)
            rows.append({"name": name, "line": d.lineno,
                         "parameters": [{"name": a.arg, "annotation": ast.unparse(a.annotation) if a.annotation else None,
                                         "hasDefault": i >= required}
                                        for i, a in enumerate(n.args.args)],
                         "returnAnnotation": ast.unparse(n.returns) if n.returns else None,
                         "docstringPresent": bool(ast.get_docstring(n)),
                         "explicitDecoratorAnnotations": False})
    return sorted(rows, key=lambda x: x["line"])

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("target", choices=TARGETS)
    p.add_argument("source_file")
    p.add_argument("--revision", required=True)
    p.add_argument("--blob", required=True)
    a = p.parse_args()
    import re
    need(bool(re.fullmatch(r"[a-f0-9]{40}", a.revision)), "Invalid revision")
    with Path(a.source_file).open("rb") as f:
        data = f.read(1_000_001)
    need(len(data) <= 1_000_000, "Source too large")
    blob = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
    need(blob == a.blob, "Git blob mismatch")
    repo, path, kind = TARGETS[a.target]
    tree = ast.parse(data)
    rows = extract_native(tree) if a.target == "agentora" else extract_mcp(tree)
    need(bool(rows) and len({x["name"] for x in rows}) == len(rows), "Empty or duplicate source identities")
    print(json.dumps({"profile": "phitrust.registry-source.v1", "scope": "source-declaration-only",
                     "source": {"id": a.target, "kind": kind, "repository": repo, "revision": a.revision,
                                "path": path, "gitBlobSha1": blob, "sha256": hashlib.sha256(data).hexdigest()},
                     "declarations": rows, "runtimeVerified": False, "authorization": "NONE"}, indent=2))

if __name__ == "__main__":
    main()
