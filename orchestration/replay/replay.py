"""Claim an editorial slot once and reconcile uncertain attempts before replay."""
import argparse
from contextlib import closing
from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
import subprocess
import uuid

ACTIONS = ("articles", "reviews", "ratings", "box-office")
SCHEMA = """
CREATE TABLE IF NOT EXISTS attempts (
  action TEXT NOT NULL,
  slot TEXT NOT NULL,
  attempt_id TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK (state IN ('running','verified','uncertain','cleared')),
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at TEXT,
  evidence TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS one_noncleared_attempt
ON attempts(action, slot) WHERE state != 'cleared';
"""


def utc_slot(value):
    try:
        parsed = datetime.fromisoformat(value)
        if parsed.tzinfo is None or parsed.second or parsed.microsecond:
            raise ValueError
        return parsed.astimezone(timezone.utc).isoformat(timespec="minutes")
    except ValueError as error:
        raise argparse.ArgumentTypeError("Use an ISO-8601 minute with explicit timezone") from error


def claim(db, action, slot):
    attempt = uuid.uuid4().hex
    with db:
        result = db.execute(
            """INSERT INTO attempts(action,slot,attempt_id,state) VALUES (?,?,?,'running')
               ON CONFLICT DO NOTHING""", (action, slot, attempt),
        )
        if result.rowcount:
            return {"attempt_id": attempt, "state": "running", "claimed": True}
        row = db.execute(
            """SELECT attempt_id,state,evidence FROM attempts
               WHERE action=? AND slot=? AND state!='cleared'""", (action, slot),
        ).fetchone()
    return dict(row, claimed=False)


def evidence_from(raw):
    value = json.loads(raw)
    if not isinstance(value, dict) or not isinstance(value.get("verified"), bool):
        raise ValueError
    count = value.get("count")
    records = value.get("records")
    if type(count) is not int or count < 0 or not isinstance(records, list):
        raise ValueError
    if count != len(records) or any(not isinstance(item, str) or not item.strip() for item in records):
        raise ValueError
    if len(set(records)) != count:
        raise ValueError
    if count == 0 and not str(value.get("reason", "")).strip():
        raise ValueError
    return {k: value[k] for k in ("verified", "count", "records", "reason") if k in value}


def run(db, args):
    config = json.loads(args.adapters.read_text())
    command = config.get(args.action)
    if command is None:
        return {"state": "blocked", "reason": "No operator-configured adapter for this action."}
    if not isinstance(command, list) or not command or any(not isinstance(arg, str) or not arg for arg in command):
        raise ValueError("Adapter must be a nonempty list of command arguments")
    if not Path(command[0]).is_absolute():
        raise ValueError("Adapter executable must use an absolute path")
    result = claim(db, args.action, args.slot)
    if not result.pop("claimed"):
        return result
    attempt = result["attempt_id"]
    try:
        job = subprocess.run(
            [*command, "--action", args.action, "--slot", args.slot, "--attempt-id", attempt],
            capture_output=True, text=True, timeout=args.timeout,
        )
        if job.returncode:
            raise ValueError(f"Adapter exited with code {job.returncode}")
        evidence = evidence_from(job.stdout)
        # A verified zero or short batch stays replayable after reconciliation.
        state = "verified" if evidence["verified"] and evidence["count"] >= args.minimum else "uncertain"
    except subprocess.TimeoutExpired:
        state, evidence = "uncertain", {"reason": "Adapter timed out. Check WordPress before replay."}
    except (ValueError, OSError) as error:
        state, evidence = "uncertain", {"reason": str(error) if isinstance(error, ValueError) and str(error).startswith("Adapter exited") else "Adapter could not supply valid read-back evidence."}
    with db:
        db.execute(
            """UPDATE attempts SET state=?, evidence=?, finished_at=CURRENT_TIMESTAMP
               WHERE attempt_id=? AND state='running'""",
            (state, json.dumps(evidence), attempt),
        )
    return {"attempt_id": attempt, "state": state, "evidence": evidence}


def reconcile(db, args):
    if not args.evidence.strip():
        raise ValueError("Reconciliation requires a WordPress read-back reference")
    state = "verified" if args.outcome == "verified" else "cleared"
    with db:
        updated = db.execute(
            """UPDATE attempts SET state=?, evidence=?, finished_at=CURRENT_TIMESTAMP
               WHERE attempt_id=? AND (state='uncertain' OR (state='running' AND ?))""",
            (state, json.dumps({"operator_read_back": args.evidence}), args.attempt_id, args.worker_stopped),
        ).rowcount
    if not updated:
        return {"state": "blocked", "reason": "Attempt is missing, already reconciled, or still marked running."}
    return {"state": state, "attempt_id": args.attempt_id}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", required=True, type=Path)
    commands = parser.add_subparsers(dest="command", required=True)
    replay = commands.add_parser("run")
    replay.add_argument("action", choices=ACTIONS)
    replay.add_argument("slot", type=utc_slot)
    replay.add_argument("--adapters", required=True, type=Path)
    replay.add_argument("--timeout", type=int, default=900)
    replay.add_argument("--minimum", type=int)
    history = commands.add_parser("history")
    history.add_argument("action", choices=ACTIONS)
    history.add_argument("slot", type=utc_slot)
    resolve = commands.add_parser("reconcile")
    resolve.add_argument("attempt_id")
    resolve.add_argument("outcome", choices=("verified", "retry-safe"))
    resolve.add_argument("--evidence", required=True)
    resolve.add_argument("--worker-stopped", action="store_true", help="Confirm an interrupted worker has stopped")
    args = parser.parse_args()
    if args.command == "run":
        if args.minimum is None:
            args.minimum = 2 if args.action == "articles" else 1
        if args.timeout < 1 or args.minimum < 1:
            parser.error("--timeout and --minimum must be positive")
    try:
        with closing(sqlite3.connect(args.db, timeout=15)) as db:
            db.row_factory = sqlite3.Row
            db.executescript(SCHEMA)
            if args.command == "run":
                result = run(db, args)
            elif args.command == "reconcile":
                result = reconcile(db, args)
            else:
                result = [dict(row) for row in db.execute(
                    "SELECT * FROM attempts WHERE action=? AND slot=? ORDER BY rowid",
                    (args.action, args.slot),
                )]
    except (OSError, ValueError, sqlite3.Error) as error:
        result = {"state": "blocked", "reason": str(error)}
    print(json.dumps(result, ensure_ascii=False))
    return int(isinstance(result, dict) and result["state"] in {"blocked", "uncertain", "running"})


if __name__ == "__main__":
    raise SystemExit(main())
