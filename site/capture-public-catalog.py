#!/usr/bin/env python3
"""Capture the published TFIBuzzZone catalog for review and reconciliation."""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from time import sleep
from urllib.error import HTTPError
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen


API = "https://tfibuzzzone.com/wp-json/wp/v2/"
TAXONOMIES = ("film_languages", "film_genres", "film_years", "film_actors", "film_directors")
SEO = ("advanced_seo_description", "jetpack_seo_html_title", "jetpack_seo_noindex",
       "jetpack_seo_schema_type", "jetpack_seo_llms_txt_always_include")
FILM_META = tuple("tfbz_" + field for field in (
    "release_date", "release_status", "runtime", "original_language", "age_rating",
    "poster_url", "trailer_url", "rating_page_id", "boxoffice_page_id", "credits",
    "ott_status", "source_url", "official_media_page",
))
PERSON_META = ("tfbz_profession", "tfbz_portrait_url", "tfbz_bio_source_url", "tfbz_bio_short")
IDENTITY = ("id", "slug", "link", "status", "modified_gmt", "featured_media", "template")
RECORD_FIELDS = IDENTITY + ("title", "content", "excerpt", "meta") + TAXONOMIES
MEDIA_FIELDS = ("id", "slug", "source_url", "mime_type", "alt_text", "caption", "title", "media_details")
TERM_FIELDS = ("id", "slug", "name", "count", "link", "parent")


class VisibleText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.hidden = 0

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style"}:
            self.hidden += 1
        if tag in {"p", "br", "div", "li", "h2", "h3"}:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in {"script", "style"}:
            self.hidden = max(0, self.hidden - 1)

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


def visible_text(field):
    parser = VisibleText()
    parser.feed((field or {}).get("rendered", ""))
    return "\n".join(line.strip() for line in "".join(parser.parts).splitlines() if line.strip())


def public_url(value):
    if not value:
        return value
    parsed = urlsplit(value)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.username:
        return ""
    query = [(k, v) for k, v in parse_qsl(parsed.query) if k in {"v", "list", "t", "p", "page_id", "attachment_id"}]
    return urlunsplit((parsed.scheme, parsed.netloc, parsed.path, urlencode(query), ""))


def read_page(route, fields, page):
    params = dict(page=page, per_page=100, orderby="id", order="asc", _fields=",".join(fields))
    request = Request(API + route + "?" + urlencode(params), headers={"User-Agent": "TFIBuzzZone owner inventory"})
    for delay in (3, 8, 20, None):
        try:
            with urlopen(request, timeout=60) as response:
                return json.load(response), int(response.headers["X-WP-Total"]), int(response.headers["X-WP-TotalPages"])
        except HTTPError as error:
            if delay is None or error.code not in {429, 502, 503, 504}:
                raise RuntimeError(f"{route} page {page} returned HTTP {error.code}") from error
            retry_after = error.headers.get("Retry-After", "")
            sleep(max(delay, int(retry_after)) if retry_after.isdecimal() else delay)


def collection(route, fields):
    rows, total, pages = read_page(route, fields, 1)
    for number in range(2, pages + 1):
        sleep(0.5)
        items, current_total, current_pages = read_page(route, fields, number)
        if (current_total, current_pages) != (total, pages):
            raise ValueError(f"{route} changed size during capture")
        rows.extend(items)
    if len({row["id"] for row in rows}) != len(rows):
        raise ValueError(f"{route} duplicate IDs")
    # WordPress can filter individual attachment rows from the anonymous response.
    if len(rows) != total and (route != "media" or len(rows) > total):
        raise ValueError(f"{route} returned {len(rows)} rows, expected {total}")
    return rows, total


def project(row, names):
    return {key: row[key] for key in names if key in row}


def record(row, film):
    item = project(row, IDENTITY)
    if item["status"] != "publish":
        raise ValueError(f"Unexpected status for record {item['id']}")
    item["link"] = public_url(item["link"])
    item["title"] = visible_text(row.get("title"))
    protected = row.get("content", {}).get("protected") or row.get("excerpt", {}).get("protected")
    if protected:
        return None
    item["description"] = visible_text(row.get("content"))
    item["excerpt"] = visible_text(row.get("excerpt"))
    meta = project(row.get("meta", {}), SEO + (FILM_META if film else PERSON_META))
    for key in ("tfbz_poster_url", "tfbz_trailer_url", "tfbz_source_url", "tfbz_official_media_page",
                "tfbz_portrait_url", "tfbz_bio_source_url"):
        if key in meta:
            meta[key] = public_url(meta[key])
    item["meta"] = meta
    if film:
        item["taxonomy_ids"] = project(row, TAXONOMIES)
    return item


def media_record(row):
    item = project(row, ("id", "slug", "mime_type", "alt_text"))
    item["source_url"] = public_url(row.get("source_url", ""))
    item["title"] = visible_text(row.get("title"))
    item["caption"] = visible_text(row.get("caption"))
    item["dimensions"] = project(row.get("media_details", {}), ("width", "height"))
    return item


def populated(rows, key):
    return sum(bool(row["meta"].get(key)) for row in rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New directory for the catalog snapshot")
    args = parser.parse_args()
    started = datetime.now(timezone.utc).isoformat(timespec="seconds")
    routes = {"tfbz-movies": RECORD_FIELDS, "tfbz-people": RECORD_FIELDS, "media": MEDIA_FIELDS}
    routes.update({route: TERM_FIELDS for route in TAXONOMIES})
    raw = {}
    totals = {}
    for route, fields in routes.items():
        raw[route], totals[route] = collection(route, fields)
        print(f"{route}: {len(raw[route])} returned, {totals[route]} advertised", flush=True)

    movies = [item for row in raw["tfbz-movies"] if (item := record(row, True)) is not None]
    people = [item for row in raw["tfbz-people"] if (item := record(row, False)) is not None]
    media = [media_record(row) for row in raw["media"]]
    terms = {route: [dict(row, name=unescape(row["name"]), link=public_url(row["link"]))
                     for row in raw[route]] for route in TAXONOMIES}
    person_ids = {person["id"] for person in people}
    unresolved = set()
    invalid_credits = []
    for movie in movies:
        raw_credits = movie["meta"].get("tfbz_credits")
        try:
            credits = json.loads(raw_credits) if isinstance(raw_credits, str) and raw_credits else raw_credits or []
            if not isinstance(credits, list) or any(
                not isinstance(credit, dict) or not isinstance(credit.get("person_id"), int)
                for credit in credits
            ):
                raise ValueError("Unexpected credit structure")
        except (ValueError, TypeError):
            invalid_credits.append(movie["id"])
            credits = []
        movie["credits"] = credits
        unresolved.update(credit["person_id"] for credit in credits if credit["person_id"] not in person_ids)
    for movie in movies:
        year_ids = set(movie["taxonomy_ids"].get("film_years", []))
        movie["release_year_terms"] = [term["name"] for term in terms["film_years"] if term["id"] in year_ids]

    files = {"movies.json": movies, "people.json": people, "media-references.json": media, "film-taxonomies.json": terms}
    args.output.mkdir(parents=True, exist_ok=False)
    checksums = {}
    for name, value in files.items():
        payload = (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode()
        if re.search(rb"(?:gh[pousr]_[a-z0-9]{20,}|sk-(?:proj-)?[a-z0-9_-]{24,}|BEGIN [A-Z ]*PRIVATE KEY)", payload, re.I):
            raise ValueError(f"Potential secret in {name}")
        (args.output / name).write_bytes(payload)
        checksums[name] = sha256(payload).hexdigest()
    manifest = {
        "api": API, "captured_from_utc": started,
        "captured_to_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "wordpress_api_counts": totals,
        "returned_counts": {route: len(rows) for route, rows in raw.items()},
        "included_counts": {"movies": len(movies), "people": len(people), "media_references": len(media)},
        "coverage": {
            "movies_with_description": sum(bool(row["description"]) for row in movies),
            "movies_with_release_year_term": sum(bool(row["release_year_terms"]) for row in movies),
            "movies_with_release_date": populated(movies, "tfbz_release_date"),
            "movies_with_runtime": populated(movies, "tfbz_runtime"),
            "movies_with_poster_reference": populated(movies, "tfbz_poster_url"),
            "movies_with_featured_attachment": sum(bool(row.get("featured_media")) for row in movies),
            "movies_with_parsed_credits": sum(bool(row["credits"]) for row in movies),
            "people_with_portrait_reference": populated(people, "tfbz_portrait_url"),
            "people_with_featured_attachment": sum(bool(row.get("featured_media")) for row in people),
            "unresolved_credit_person_ids": sorted(unresolved),
            "invalid_credit_movie_ids": invalid_credits,
        },
        "sha256": checksums,
    }
    (args.output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
