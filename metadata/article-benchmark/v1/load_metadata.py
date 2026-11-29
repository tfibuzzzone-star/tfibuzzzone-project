#!/usr/bin/env python3
"""Import one immutable GitHub CSV snapshot into a SQLite QA metadata database.
No WordPress or production database access. Blank ratings remain NULL.
"""
import argparse, csv, hashlib, io, json, sqlite3
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SOURCES = {"A.V. Club":"The A.V. Club","Deadline":"Deadline","Heavy":"Heavy",
"IndieWire":"IndieWire","Pitchfork":"Pitchfork","Rolling Stone":"Rolling Stone Australia",
"Upworthy":"Upworthy","Variety":"Variety Australia","Vibe":"Vibe","Vulture":"Vulture"}
IDS = {name: "S%02d" % (i+1) for i,name in enumerate(SOURCES)}
EXPECTED = {"A%03d" % i for i in range(1,501)}
FILES = ("decisions.csv","competitor-comparison.csv","research-sources.csv")

def require(condition, message):
    if not condition:
        raise ValueError(message)

def read_rows(blob):
    reader = csv.DictReader(io.StringIO(blob.decode("utf-8-sig"), newline=""))
    result = list(reader)
    require(reader.fieldnames and all(None not in r and all(v is not None for v in r.values()) for r in result), "Malformed CSV")
    return result

def rating(value):
    if not value.strip():
        return None
    n = float(value)
    require(0 <= n <= 10, "Rating outside range")
    return n

def load(db_path, root=ROOT):
    blobs = [(root / n).read_bytes() for n in FILES]
    digest = hashlib.sha256(b"".join(hashlib.sha256(b).digest() for b in blobs)).hexdigest()
    snapshot = digest
    decisions, comparisons, research = map(read_rows,blobs)
    for rows in (decisions, comparisons):
        require(len(rows)==500 and {r["ID"] for r in rows}==EXPECTED, "Expected exactly A001-A500, no duplicates")
    require(set(SOURCES).issubset(comparisons[0]),"Missing competitor columns")
    indexed = {r["ID"]:r for r in comparisons}
    for r in decisions:
        require(r["Parameter"]==indexed[r["ID"]]["Parameter"] and r["Category"]==indexed[r["ID"]]["Category"],"Comparison row mismatch "+r["ID"])
    evidence = {r["Reference"]:r for r in research}
    require(all(alias in evidence for alias in SOURCES.values()),"Missing source references")
    with sqlite3.connect(db_path) as db:
        db.executescript((root/"schema.sql").read_text(encoding="utf-8"))
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN IMMEDIATE")
        exists = db.execute("SELECT 1 FROM uiux_snapshot WHERE snapshot_id=?",(snapshot,)).fetchone()
        if not exists:
            db.execute("INSERT INTO uiux_snapshot VALUES (?,?,?)",(snapshot,datetime.now(timezone.utc).isoformat(),digest))
            for name,alias in SOURCES.items():
                e=evidence[alias]
                db.execute("INSERT INTO uiux_source_master VALUES (?,?,?,?,?)",(snapshot,IDS[name],name,e["URL"] or None,e["Evidence retrieved / limits"]))
            for i,e in enumerate(research):
                db.execute("INSERT INTO uiux_research_evidence VALUES (?,?,?,?,?)",(snapshot,i,e["Reference"],e["Evidence retrieved / limits"],e["URL"] or None))
            for r in decisions:
                pid=r["ID"]
                target=r["Upgrade to 10/10 / acceptance target"]
                db.execute("INSERT INTO uiux_parameter_master VALUES (?,?,?,?,?,?)",(snapshot,pid,r["Category"],r["Parameter"],target,r["Verification method"]))
                selected=r["Selected reference"]
                n=rating(r["Example suitability /10"])
                canonical = {"Variety Australia":"Variety", "Rolling Stone Australia":"Rolling Stone"}.get(selected, selected)
                require(n is None or canonical in IDS, "Rated selection must identify a known publisher: "+pid+" "+selected)
                require(r["Draft code evidence flag"] in ("0","1"),"Invalid implementation flag")
                require(r["Final acceptance"] != "Accepted","This initial snapshot is not independently certified; require a reviewed QA workflow for acceptance")
                db.execute("INSERT INTO uiux_design_decision VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",(snapshot,pid,IDS.get(canonical),selected,n,r["Source selection status"],r["Selection basis"],r["Why this choice"],target,r["Evidence URL"] or None,r["Evidence limits"],10))
                db.execute("INSERT INTO uiux_implementation_status VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",(snapshot,pid,r["Original audit status"],r["Original TFIBuzzZone finding"],r["Implementation status"],int(r["Draft code evidence flag"]),r["Implementation evidence (5105 / 5122)"],r["Testing status"],rating(r["Independent reviewer rating /10"]),r["Final acceptance"],r["Remarks"],r["Last updated (SGT)"]))
                for name in SOURCES:
                    observation=indexed[pid][name]
                    status="unverified" if not observation.strip() or observation.startswith("NV") else "observation_only"
                    # Do not invent a per-source numeric score or evidence URL from a sample-level URL.
                    db.execute("INSERT INTO uiux_source_assessment VALUES (?,?,?,?,?,?,?)",(snapshot,pid,IDS[name],observation,status,None,None))
        counts={}
        for table in ("uiux_parameter_master","uiux_source_master","uiux_source_assessment","uiux_design_decision","uiux_implementation_status","uiux_research_evidence","uiux_qa_results"):
            counts[table]=db.execute("SELECT COUNT(*) FROM "+table+" WHERE snapshot_id=?",(snapshot,)).fetchone()[0]
        for name,n in {"uiux_parameter_master":500,"uiux_source_master":10,"uiux_source_assessment":5000,"uiux_design_decision":500,"uiux_implementation_status":500}.items():
            require(counts[name]==n,"Invalid loaded row count "+name)
        counts["configured"]=db.execute("SELECT SUM(draft_configured) FROM uiux_implementation_status WHERE snapshot_id=?",(snapshot,)).fetchone()[0]
        counts["provisional_source_ratings"]=db.execute("SELECT COUNT(provisional_rating) FROM uiux_design_decision WHERE snapshot_id=?",(snapshot,)).fetchone()[0]
        counts["independent_acceptances"]=db.execute("SELECT COUNT(*) FROM uiux_implementation_status WHERE snapshot_id=? AND final_acceptance='Accepted'",(snapshot,)).fetchone()[0]
        require(counts["configured"]==sum(int(r["Draft code evidence flag"]) for r in decisions),"Coverage mismatch")
        require(counts["provisional_source_ratings"]==sum(bool(r["Example suitability /10"].strip()) for r in decisions),"Rating mismatch")
        require(counts["independent_acceptances"]==0,"Unexpected acceptance")
        require(not db.execute("PRAGMA foreign_key_check").fetchall(),"Foreign key failure")
        return {"snapshot_id":snapshot,"already_loaded":bool(exists),"counts":counts}

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--db",required=True,type=Path,help="Local/staging SQLite file, never production WordPress")
    args=p.parse_args()
    print(json.dumps(load(args.db),indent=2))
