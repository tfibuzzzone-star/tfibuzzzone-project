"""Report district review coverage from the evidence sheets and directory snapshot."""

import csv
import re
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

REVIEW_DIR = Path(__file__).resolve().parent
SNAPSHOT = REVIEW_DIR.parent.parent / "TBZ-Theatre-Directory-Draft.csv"
REQUIRED_FIELDS = {
    "record_id",
    "current_district",
    "district_source",
    "operating_status",
    "operator_verified_layouts",
    "public_match_status",
    "public_name",
    "public_provider_id",
    "public_source",
    "public_postal_pin",
    "checked_utc_date",
}
BOOKING_SOURCES = {"www.district.in", "in.bookmyshow.com"}


def read_index(path, key, required_fields):
    indexed = {}
    with path.open(encoding="utf-8", newline="") as source:
        reader = csv.DictReader(source)
        missing = required_fields.difference(reader.fieldnames or ())
        if missing:
            raise ValueError(f"{path.name}: missing columns {', '.join(sorted(missing))}")
        for row in reader:
            row_id = row[key]
            if None in row or any(value is None for value in row.values()):
                raise ValueError(f"{path.name}:{reader.line_num}: malformed CSV row")
            if not row_id or row_id in indexed:
                raise ValueError(f"{path.name}:{reader.line_num}: missing or duplicate {key} {row_id!r}")
            indexed[row_id] = row
    return indexed


def validate_evidence(row, path, snapshot):
    record_id = row["record_id"]
    name = f"{path.name} · {record_id}"
    if record_id not in snapshot and not record_id.startswith("candidate-"):
        raise ValueError(f"{name}: ID is missing from the directory snapshot")
    if record_id in snapshot:
        source_ids = row.get("government_record_ids", row.get("cbc_record_ids", ""))
        if source_ids != snapshot[record_id]["government_record_ids"]:
            raise ValueError(f"{name}: government IDs differ from the directory snapshot")

    if row["current_district"] and not row["district_source"]:
        raise ValueError(f"{name}: district assignment needs a source")
    if row["public_name"] and not row["public_source"]:
        raise ValueError(f"{name}: public name needs a source")
    pin = row["public_postal_pin"]
    if pin and not re.fullmatch(r"[1-9][0-9]{5}", pin):
        raise ValueError(f"{name}: invalid public postal PIN")

    try:
        date.fromisoformat(row["checked_utc_date"])
        layouts = int(row["operator_verified_layouts"])
        if layouts < 0:
            raise ValueError("negative layout count")
    except ValueError as error:
        raise ValueError(f"{name}: invalid check date or layout count") from error


def public_reference(row):
    """Identify a provider listing even when the captured link has a show date."""
    parsed = urlsplit(row["public_source"])
    host = parsed.hostname
    if host not in BOOKING_SOURCES or row["public_match_status"] == "Historical listing":
        return None
    provider_id = row["public_provider_id"].strip().upper()
    if provider_id:
        return host, provider_id

    # A single city catalogue can support several different venue names.
    return host, parsed.path.rstrip("/").casefold(), row["public_name"].strip().casefold()


def summarize(snapshot_path=SNAPSHOT, review_dir=REVIEW_DIR):
    snapshot = read_index(snapshot_path, "preview_id", {"preview_id", "state", "government_record_ids"})
    reviews = defaultdict(list)
    files = sorted(review_dir.glob("*.csv"))
    for path in files:
        for record_id, row in read_index(path, "record_id", REQUIRED_FIELDS).items():
            validate_evidence(row, path, snapshot)
            reviews[record_id].append(row)

    existing_ids = reviews.keys() & snapshot.keys()
    additional_ids = reviews.keys() - snapshot.keys()
    snapshot_counts = Counter(row["state"] for row in snapshot.values())
    reviewed_counts = Counter(snapshot[record_id]["state"] for record_id in existing_ids)
    districts = Counter()
    conflicts = {}
    listings = set()
    records_with_layouts = 0
    records_with_operator_confirmation = 0

    for record_id, evidence in sorted(reviews.items()):
        district_names = {row["current_district"] for row in evidence if row["current_district"]}
        if len(district_names) == 1:
            districts[next(iter(district_names))] += 1
        elif district_names:
            conflicts[record_id] = sorted(district_names)
        else:
            districts["Unresolved"] += 1

        listings.update(ref for row in evidence if (ref := public_reference(row)))
        records_with_layouts += any(int(row["operator_verified_layouts"]) > 0 for row in evidence)
        records_with_operator_confirmation += any(
            row["operating_status"].strip().casefold() == "operator confirmed" for row in evidence
        )

    return {
        "files": len(files),
        "evidence_rows": sum(len(evidence) for evidence in reviews.values()),
        "existing_records": len(existing_ids),
        "additional_leads": len(additional_ids),
        "shared_ids": sum(len(evidence) > 1 for evidence in reviews.values()),
        "snapshot_counts": snapshot_counts,
        "reviewed_counts": reviewed_counts,
        "districts": districts,
        "conflicts": conflicts,
        "booking_references": len(listings),
        "records_with_layouts": records_with_layouts,
        "records_with_operator_confirmation": records_with_operator_confirmation,
    }


def main():
    try:
        report = summarize()
    except (OSError, ValueError) as error:
        raise SystemExit(str(error)) from error

    print(f"Evidence sheets: {report['files']}")
    print(f"Evidence rows: {report['evidence_rows']}")
    print(f"Existing directory records reviewed: {report['existing_records']}")
    print(f"Additional leads: {report['additional_leads']}")
    print(f"Record IDs appearing in multiple sheets: {report['shared_ids']}")
    for state, total in sorted(report["snapshot_counts"].items()):
        print(f"{state} snapshot records reviewed: {report['reviewed_counts'][state]} of {total}")
    print(f"Distinct public booking listing references: {report['booking_references']}")
    print(f"Records with operator-confirmed operating status: {report['records_with_operator_confirmation']}")
    print(f"Records with an operator-verified layout: {report['records_with_layouts']}")
    print("Current district by unique record")
    for district, count in sorted(report["districts"].items()):
        print(f"  {district}: {count}")
    for record_id, districts in report["conflicts"].items():
        print(f"  Conflicting districts for {record_id}: {', '.join(districts)}")


if __name__ == "__main__":
    main()
