#!/usr/bin/env python3
"""Rebuild manifest.json and PLUGIN-COVERAGE.md, or check files with --check."""
import hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP = {"manifest.json"}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def files():
    return {str(p.relative_to(ROOT)): sha(p) for p in sorted(ROOT.rglob("*"))
            if p.is_file() and p.name != ".DS_Store" and "__pycache__" not in p.parts
            and str(p.relative_to(ROOT)) not in SKIP}


def header_version(folder):
    for php in sorted(folder.glob("*.php")):
        m = re.search(r"^[ *]*Version:\s*(\S+)", php.read_text(errors="replace"), re.M)
        if m:
            return m.group(1)
    return None


def coverage():
    rows = []
    for p in json.loads((ROOT / "wordpress/config/plugins.json").read_text()):
        slug = p["plugin_file"].split("/")[0]
        if not re.match(r"(tfbz|tfibz|tbz|tfibuzzzone|tmdb-backfill|179a477a)", slug):
            continue
        exact, older = ROOT / "wordpress/plugins" / slug, ROOT / "wordpress/plugins-older-than-live" / slug
        public = ROOT / "wordpress/plugins-public-assets" / slug
        if exact.is_dir():
            repo = header_version(exact)
            state = "same version" if repo == p["version"] else "rebuilt, version label differs"
        elif older.is_dir():
            state, repo = "older source only", header_version(older)
        elif public.is_dir():
            state, repo = "CSS/JS only, PHP missing", None
        else:
            state, repo = "missing", None
        rows.append((p["name"], slug, p["version"], p["status"], repo or "none", state))
    return rows


if "--check" in sys.argv:
    want = json.loads((ROOT / "manifest.json").read_text())["files"]
    have = files()
    bad = [f for f in want if have.get(f) != want[f]] + [f for f in have if f not in want]
    print("\n".join(bad) or f"OK: {len(want)} files match the manifest")
    sys.exit(bool(bad))

rows = coverage()
order = ["same version", "rebuilt, version label differs", "older source only", "CSS/JS only, PHP missing", "missing"]
rows.sort(key=lambda r: (order.index(r[5]), r[1]))
out = ["# Custom plugin coverage", "", "Live versions were read from tfibuzzzone.com on 22 December 2026.", ""]
out += [f"- {s}: {sum(r[5] == s for r in rows)}" for s in order]
out += ["", "| Plugin | Folder | Live version | Live status | Version here | Source here |", "| --- | --- | --- | --- | --- | --- |"]
out += ["| " + " | ".join(r) + " |" for r in rows]
(ROOT / "PLUGIN-COVERAGE.md").write_text("\n".join(out) + "\n")
f = files()
(ROOT / "manifest.json").write_text(json.dumps({"captured": "2026-12-22", "site": "tfibuzzzone.com", "files": f}, indent=1) + "\n")
print(len(f), "files;", {s: sum(r[5] == s for r in rows) for s in order})
