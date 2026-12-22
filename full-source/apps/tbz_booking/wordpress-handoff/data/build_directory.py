"""Build the draft directory from the captured CBC records and reviewed listings."""

import csv
import json
import re
import unicodedata
from pathlib import Path

DATA = Path(__file__).resolve().parent
ASSETS = DATA.parent / "tbz-booking" / "assets"
AP = "Andhra Pradesh"
TG = "Telangana"
CBC = "https://cbcindia.gov.in/hi/digital_cinema/"
DATE = "2026-12-04"

TELANGANA_AREAS = set(
    "adilabad|chandanagar|hyderabad|ieeja|jagtial|jangaon|jayashankar bhoopalpally|"
    "jogulamba gadwal|kamareddy|karimnagar|khammam|mahabubabad|mahabubnagar|mahbubnagar|"
    "mallapur|mancherial|medak|medchal|mehabubnagar|nagarkurnool|nalgonda|nirmal|nizamabad|"
    "peddapalli|rajanna sircilla|ranga reddy|rangareddy|sangareddy|siddipet|suryapet|"
    "telangana|vikarabad|wanaparthy|warangal|warangal rural|warangal urban|yadadri bhuvanagiri".split("|")
)

AREA_ALIASES = {
    "ananthapur": "Anantapur",
    "east godavari district": "East Godavari",
    "jayashankar bhoopalpally": "Jayashankar Bhupalpally",
    "kadapa": "YSR Kadapa",
    "mahbubnagar": "Mahabubnagar",
    "mehabubnagar": "Mahabubnagar",
    "prakasham": "Prakasam",
    "proddatur": "YSR Kadapa",
    "rangareddy": "Ranga Reddy",
    "nellore": "Sri Potti Sriramulu Nellore",
    "srikakukalam": "Srikakulam",
    "vijayanagaram": "Vizianagaram",
    "vijaywada": "Vijayawada",
    "visakhapatnam vizag": "Visakhapatnam",
    "vizag": "Visakhapatnam",
    "ysr district kadapa cuddapah": "YSR Kadapa",
    "ysr district kadappa cuddapah": "YSR Kadapa",
}
CITY_ALIASES = {
    "cuddapah": "Kadapa",
    "cuddapa": "Kadapa",
    "kadappa": "Kadapa",
    "kamalapura": "Kamalapuram",
    "ranga reddy": "Ranga Reddy",
    "rangareddi": "Ranga Reddy",
    "rangareddy": "Ranga Reddy",
    "tirupathi": "Tirupati",
    "vijaywada": "Vijayawada",
    "vizag": "Visakhapatnam",
    "vizianagram": "Vizianagaram",
}
SCREEN = re.compile(r"\s*[-–,]?\s*\b(screen|audi(?:torium)?|scr)\.?\s*[-.#:]?\s*(\d{1,2})\b", re.I)
DASH_NUMBER = re.compile(r"\s+[-–]\s*(\d{1,2})$")
CHAIN_NUMBER = re.compile(r"\s+(\d{1,2})$")


def clean(text):
    return " ".join(text.split())


def key(text):
    normalized = unicodedata.normalize("NFKD", text).casefold()
    return " ".join(re.findall(r"[^\W_]+", normalized, flags=re.UNICODE))


def display(text):
    return text.title() if text.isupper() else text


def venue_and_screen(name, group):
    named = SCREEN.search(name)
    if named:
        base = clean((name[:named.start()] + " " + name[named.end():]).strip(" ,–-"))
        if base:
            return base, f"{named[1].capitalize()} {named[2]}"

    numbered = DASH_NUMBER.search(name)
    if not numbered and group in {"INX", "PVR", "KHUSHI"} and re.match(r"^(INOX|PVR|Cinepolis)\b", name, re.I):
        numbered = CHAIN_NUMBER.search(name)
    if numbered and name[:numbered.start()].strip():
        return name[:numbered.start()].strip(), f"Screen {numbered[1]}"
    return name, None


def build():
    groups = {}
    for line in (DATA / "cbc-theatre-records.ndjson").read_text().splitlines():
        row = json.loads(line)
        source_area = clean(row["area"])
        area_key = key(source_area)
        state = TG if area_key in TELANGANA_AREAS else row["state"]
        if state == TG and area_key in {"kadapa", "east godavari"}:
            state = AP
        source_city = clean(row["city"])
        city = CITY_ALIASES.get(key(source_city), display(source_city))
        area = AREA_ALIASES.get(area_key, display(source_area))
        name = clean(row["name"])
        base, screen = venue_and_screen(name, row["group"])
        group_key = (state, key(city or area), key(base))

        if group_key not in groups:
            groups[group_key] = {
                "id": "cbc-" + row["id"],
                "name": display(base),
                "state": state,
                "city": city,
                "area": area,
                "records": [],
            }
        groups[group_key]["records"].append({
            "id": row["id"],
            "name": name,
            "sourceArea": source_area,
            "sourceState": row["state"],
            "sourceCity": source_city,
            "screen": screen,
            "seats": int(row["capacity"]) if row["capacity"].isdigit() else None,
        })

    result = list(groups.values())
    reviewed = json.loads((DATA / "reviewed-venues.json").read_text())
    featured = []
    for reviewed_venue in reviewed:
        cbc_id = reviewed_venue.get("cbcId")
        if cbc_id:
            current = next(venue for venue in result if any(r["id"] == cbc_id for r in venue["records"]))
            result.remove(current)
            current.update(reviewed_venue)
        else:
            current = {"records": [], **reviewed_venue}
        featured.append(current)

    result.sort(key=lambda venue: (venue["state"], key(venue["city"]), key(venue["name"])))
    return featured + result


def main():
    venues = build()
    ap_count = sum(v["state"] == AP for v in venues)
    print({
        "listings": len(venues),
        "andhra_pradesh": ap_count,
        "telangana": len(venues) - ap_count,
        "source_records": sum(len(v["records"]) for v in venues),
        "named_screen_records": sum(bool(r["screen"]) for v in venues for r in v["records"]),
        "public_listing_matches": sum(bool(v.get("source")) for v in venues),
        "corrected_state_rows": sum(r["sourceState"] != v["state"] for v in venues for r in v["records"]),
        "operator_verified_layouts": 0,
    })
    payload = {"checked": DATE, "governmentSource": CBC, "venues": venues}
    (ASSETS / "directory.js").write_text(
        "window.tbzDirectory = " + json.dumps(payload, ensure_ascii=True, separators=(",", ":")) + ";\n"
    )

    with (DATA / "tbz-theatre-leads.csv").open("w", newline="", encoding="utf-8") as stream:
        writer = csv.writer(stream)
        writer.writerow([
            "preview_id", "venue", "state", "city", "directory_area", "current_district",
            "listed_address", "postal_pin", "government_record_ids", "named_screen_leads",
            "public_listing", "government_source", "date_checked", "operating_status", "public_operating_evidence",
            "operator_verified_layouts",
        ])
        for venue in venues:
            records = venue["records"]
            writer.writerow([
                venue["id"], venue["name"], venue["state"], venue["city"], venue["area"], venue.get("district", ""),
                venue.get("address", ""), venue.get("pin", ""), "; ".join(r["id"] for r in records),
                "; ".join(f"{r['screen']} ({r['id']})" for r in records if r["screen"]),
                venue.get("source", ""), CBC if records else "", DATE, "Pending operator confirmation",
                venue.get("statusEvidence", ""), 0,
            ])


if __name__ == "__main__":
    main()
