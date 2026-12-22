"""Check geometry and printed labels in a TBZ pilot layout CSV."""

import argparse
import csv
import json
from collections import Counter
from pathlib import Path


COLUMNS = (
    "section", "section_order", "row_label", "row_order", "group_order",
    "position", "seat_label", "kind", "aisle_before_row",
)
KINDS = {"standard", "premium", "recliner", "companion", "wheelchair", "gap"}
ORDERS = ("section_order", "row_order", "group_order", "position")


def bind(mapping, key, value, label, line, errors):
    if key in mapping and mapping[key] != value:
        errors.append(f"Line {line}: conflicting {label}.")
    else:
        mapping[key] = value


def inspect(source):
    sections = {}
    section_orders = {}
    rows = {}
    row_orders = {}
    positions = set()
    labels = set()
    counts = Counter()
    groups = {}
    errors = []
    with source.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if tuple(reader.fieldnames or ()) != COLUMNS:
            return {}, ["Use the column names in the TBZ seat-layout template."]

        for line, raw in enumerate(reader, start=2):
            if None in raw or None in raw.values():
                errors.append(f"Line {line}: unexpected number of values.")
                continue

            item = {name: value.strip() for name, value in raw.items()}
            if not any(item.values()):
                continue
            if (
                not item["section"]
                or not item["row_label"]
                or item["kind"] not in KINDS
                or item["aisle_before_row"].lower() not in {"yes", "no"}
            ):
                errors.append(f"Line {line}: include a section, row, supported kind and yes/no aisle value.")
                continue
            if not all(item[field].isascii() and item[field].isdigit() and int(item[field]) > 0 for field in ORDERS):
                errors.append(f"Line {line}: orders and position must be positive integers.")
                continue

            section_order, row_order, group, position = (int(item[field]) for field in ORDERS)
            section = item["section"]
            row = (section, item["row_label"])
            label = item["seat_label"]
            kind = item["kind"]

            bind(sections, section, section_order, "section order", line, errors)
            bind(section_orders, section_order, section, "section at this order", line, errors)
            bind(rows, row, (row_order, item["aisle_before_row"].lower()), "row order or between-row aisle", line, errors)
            bind(row_orders, (section, row_order), row[1], "row at this order", line, errors)

            coordinate = row + (position,)
            if coordinate in positions:
                errors.append(f"Line {line}: duplicate position in the same row.")
            positions.add(coordinate)
            groups.setdefault(row, []).append((position, group, line))

            if bool(label) == (kind == "gap"):
                errors.append(f"Line {line}: a seat or wheelchair space needs a printed label and a gap must be blank.")
            if label:
                printed = row + (label,)
                if printed in labels:
                    errors.append(f"Line {line}: duplicate printed seat label in the same row.")
                labels.add(printed)

            counts[kind] += 1

    if not counts:
        errors.append("No layout positions found.")
    for row, entries in groups.items():
        previous_group = 0
        for _, group, line in sorted(entries):
            if group < previous_group:
                errors.append(f"Line {line}: group order goes backward in {row[0]} row {row[1]}.")
            previous_group = group

    summary = {
        "sections": len(sections),
        "rows": len(rows),
        "mapped_seats": sum(value for kind, value in counts.items() if kind not in {"gap", "wheelchair"}),
        "wheelchair_spaces": counts["wheelchair"],
        "marked_gaps": counts["gap"],
    }
    if counts and not (summary["mapped_seats"] or summary["wheelchair_spaces"]):
        errors.append("No seats or wheelchair spaces found.")
    return summary, errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("layout_csv", type=Path)
    args = parser.parse_args()
    summary, errors = inspect(args.layout_csv)
    print(json.dumps({"passed": not errors, "summary": summary, "errors": errors}, indent=2))
    raise SystemExit(bool(errors))


if __name__ == "__main__":
    main()
