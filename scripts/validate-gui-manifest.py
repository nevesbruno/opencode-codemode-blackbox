#!/usr/bin/env python3
"""Valida gui/plugin.toml contra o plugin.schema.json do contrato de GUI."""
import json
import re
import sys
import tomllib
from pathlib import Path

root = Path(__file__).resolve().parent.parent
manifest = tomllib.loads((root / "gui" / "plugin.toml").read_text())
schema = json.loads(
    (root / "node_modules" / "@opencode" / "plugin" / "gui-experimental" / "plugin.schema.json").read_text()
)

TYPES = {
    "object": dict,
    "array": list,
    "string": str,
    "boolean": bool,
    "number": (int, float),
    "integer": int,
    "null": type(None),
}
errors = []


def check(value, spec, path):
    kind = spec.get("type")
    if kind:
        expected = TYPES[kind]
        wrong_bool = kind in ("number", "integer") and isinstance(value, bool)
        if not isinstance(value, expected) or wrong_bool:
            errors.append(f"{path}: esperado {kind}, veio {type(value).__name__}")
            return
    if "enum" in spec and value not in spec["enum"]:
        errors.append(f"{path}: {value!r} fora de {spec['enum']}")
    if isinstance(value, str) and "pattern" in spec and not re.search(spec["pattern"], value):
        errors.append(f"{path}: {value!r} não casa com {spec['pattern']}")
    if isinstance(value, dict):
        for key in spec.get("required", []):
            if key not in value:
                errors.append(f"{path}: falta {key}")
        props = spec.get("properties", {})
        if spec.get("additionalProperties") is False:
            for key in value:
                if key not in props:
                    errors.append(f"{path}: chave extra {key}")
        for key, sub in props.items():
            if key in value:
                check(value[key], sub, f"{path}.{key}")
    if isinstance(value, list):
        if spec.get("uniqueItems"):
            seen = [json.dumps(item, sort_keys=True) for item in value]
            if len(seen) != len(set(seen)):
                errors.append(f"{path}: itens repetidos")
        if "items" in spec:
            for index, item in enumerate(value):
                check(item, spec["items"], f"{path}[{index}]")


check(manifest, schema, "plugin")
if errors:
    print("\n".join(errors))
    sys.exit(1)
print(f"plugin.toml válido: id={manifest['id']} contract={manifest['contract']} capabilities={manifest.get('capabilities')}")
