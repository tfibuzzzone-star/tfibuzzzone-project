"""Check a TBZ theatre catalogue before review. Uses the Python standard library."""

import argparse
import json
import re
import sys
from datetime import date
from pathlib import Path


class CatalogueError(ValueError):
    """One problem, with its location in the submitted catalogue."""


def require(condition, path, message):
    if not condition:
        raise CatalogueError(f"{path}: {message}")


def object_at(value, path):
    require(isinstance(value, dict), path, "expected an object")
    return value


def text_at(record, key, path):
    value = record.get(key)
    require(isinstance(value, str) and value and value == value.strip(),
            f"{path}.{key}", "expected nonempty text without outer spaces")
    return value


def entries(record, key, path):
    values = record.get(key)
    require(isinstance(values, list) and values, f"{path}.{key}", "expected a nonempty list")
    for index, value in enumerate(values):
        location = f"{path}.{key}[{index}]"
        yield object_at(value, location), location


def unique(value, seen, path):
    require(value not in seen, path, f"duplicate value {value!r}")
    seen.add(value)


def capacity(record, path, counted):
    declared = record.get("capacity")
    require(type(declared) is int and declared > 0, f"{path}.capacity", "expected a positive integer")
    require(declared == counted, f"{path}.capacity", f"declares {declared}, counted {counted} seats")


def provenance(record, path):
    location = f"{path}.source"
    source = object_at(record.get("source"), location)
    kind = text_at(source, "kind", location)
    require(kind in {"fictional", "operator"}, location, "expected fictional or operator source")
    text_at(source, "reference", location)
    date_at(source, "date", location)
    return kind


def date_at(record, key, path):
    value = text_at(record, key, path)
    try:
        canonical = date.fromisoformat(value).isoformat()
    except ValueError:
        canonical = None
    require(canonical == value, f"{path}.{key}", "expected a valid YYYY-MM-DD date")


def validate_layout(layout, path):
    date_at(layout, "effective_from", path)
    row_labels, seat_ids = set(), set()
    total = 0
    for row, row_path in entries(layout, "rows", path):
        unique(text_at(row, "label", row_path), row_labels, f"{row_path}.label")
        labels = set()
        for position, pos_path in entries(row, "positions", row_path):
            kind = text_at(position, "type", pos_path)
            require(kind in {"seat", "aisle", "gap"}, pos_path, "unknown position type")
            if kind == "seat":
                unique(text_at(position, "id", pos_path), seat_ids, f"{pos_path}.id")
                unique(text_at(position, "label", pos_path), labels, f"{pos_path}.label")
            else:
                require("id" not in position and "label" not in position, pos_path,
                        "aisles and gaps cannot have seat identifiers or labels")
        capacity(row, row_path, len(labels))
        total += len(labels)
    capacity(layout, path, total)


def validate(catalogue):
    root = object_at(catalogue, "$")
    require(type(root.get("version")) is int and root["version"] == 1, "$.version", "expected version 1")
    identifiers = set()
    permitted_states = {"IN-AP": "Andhra Pradesh", "IN-TS": "Telangana"}

    def nodes(parent, key, path):
        for node, location in entries(parent, key, path):
            unique(text_at(node, "id", location), identifiers, f"{location}.id")
            text_at(node, "name", location)
            yield node, location

    for state, state_path in nodes(root, "states", "$"):
        require(permitted_states.get(state["id"]) == state["name"], state_path,
                "expected IN-AP/Andhra Pradesh or IN-TS/Telangana")
        for district, district_path in nodes(state, "districts", state_path):
            for town, town_path in nodes(district, "localities", district_path):
                require(town.get("kind") in ("city", "town"), town_path, "expected city or town")
                for venue, venue_path in nodes(town, "theatres", town_path):
                    text_at(venue, "address", venue_path)
                    pin = text_at(venue, "pin", venue_path)
                    require(re.fullmatch(r"[1-9][0-9]{5}", pin), f"{venue_path}.pin",
                            "expected a six-digit PIN starting with 1–9")
                    venue_kind = provenance(venue, venue_path)
                    for screen, screen_path in nodes(venue, "screens", venue_path):
                        for layout, layout_path in entries(screen, "layouts", screen_path):
                            unique(text_at(layout, "id", layout_path), identifiers, f"{layout_path}.id")
                            layout_kind = provenance(layout, layout_path)
                            require(venue_kind != "fictional" or layout_kind == "fictional",
                                    layout_path, "a fictional venue must use fictional layouts")
                            validate_layout(layout, layout_path)


def unique_keys(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, "JSON", f"duplicate field {key!r}")
        result[key] = value
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalogue", type=Path, help="path to a UTF-8 JSON catalogue")
    args = parser.parse_args()
    try:
        with args.catalogue.open(encoding="utf-8") as source:
            validate(json.load(source, object_pairs_hook=unique_keys))
    except (OSError, ValueError) as error:
        print(f"Invalid catalogue: {error}", file=sys.stderr)
        return 1
    print("Catalogue structure and seat counts passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
