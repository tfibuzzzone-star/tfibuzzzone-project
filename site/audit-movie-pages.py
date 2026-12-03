#!/usr/bin/env python3
"""Audit TFIBuzzZone's published movie pages using anonymous HTTP only."""

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from gzip import BadGzipFile, GzipFile
from html import unescape
from html.parser import HTMLParser
from http.client import IncompleteRead
import json
from pathlib import Path
import re
import sys
from threading import Lock
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urljoin, urlsplit
from urllib.request import Request, urlopen


SITE = "https://tfibuzzzone.com"
API = SITE + "/wp-json/wp/v2/tfbz-movies"
FIELDS = "id,slug,link,title,excerpt,featured_media,film_years,film_actors,film_directors,meta"
VOID = set("area base br col embed hr img input link meta param source track wbr".split())
TRANSIENT = {408, 425, 429, 500, 502, 503, 504}
CAST_ROLE = re.compile(r"\b(?:cast|actor|actress|appearance|cameo|performer)\b", re.I)
CREW_ROLE = re.compile(
    r"\b(?:director|direction|producer|production|music|composer|cinematograph\w*|"
    r"screenplay|writer|editor|editing|choreograph\w*|lyricist|sound|lyrics|stunts|choreography)\b", re.I
)
PROVIDERS = (
    "netflix.com", "primevideo.com", "zee5.com", "aha.video", "hotstar.com", "jiohotstar.com",
    "sonyliv.com", "sunnxt.com", "etvwin.com", "lionsgateplay.com", "mubi.com", "youtube.com",
    "youtu.be", "apple.com", "play.google.com", "amazon.com", "amazon.in",
)


class Client:
    def __init__(self, interval, retries, timeout):
        self.interval = interval
        self.retries = retries
        self.timeout = timeout
        self.lock = Lock()
        self.next_request = 0.0

    def pause(self, seconds):
        with self.lock:
            self.next_request = max(self.next_request, monotonic() + seconds)

    def wait_turn(self):
        while True:
            with self.lock:
                remaining = self.next_request - monotonic()
                if remaining <= 0:
                    self.next_request = monotonic() + self.interval
                    return
            sleep(remaining)

    def get(self, url, limit=None):
        request = Request(url, headers={
            "User-Agent": "TFIBuzzZone catalogue audit/1.0", "Accept-Encoding": "gzip",
        })
        for attempt in range(self.retries + 1):
            self.wait_turn()
            delay = min(2 ** (attempt + 1), 30)
            try:
                with urlopen(request, timeout=self.timeout) as response:
                    if response.headers.get("Content-Encoding", "").casefold() == "gzip":
                        with GzipFile(fileobj=response) as decoded:
                            content = decoded.read(limit)
                    else:
                        content = response.read(limit)
                    return content, response.headers, response.status, response.url
            except HTTPError as error:
                error.close()
                if error.code not in TRANSIENT or attempt == self.retries:
                    raise
                retry_after = error.headers.get("Retry-After", "")
                if retry_after.isdecimal():
                    delay = max(delay, int(retry_after))
                elif retry_after:
                    try:
                        retry_time = parsedate_to_datetime(retry_after)
                        delay = max(delay, (retry_time - datetime.now(timezone.utc)).total_seconds())
                    except (TypeError, ValueError):
                        pass
                if error.code in {429, 503}:
                    self.pause(delay)
            except URLError as error:
                if attempt == self.retries or re.search(r"Tunnel connection failed: 40[137]\b", str(error.reason)):
                    raise
            except (TimeoutError, ConnectionError, EOFError, IncompleteRead, BadGzipFile):
                if attempt == self.retries:
                    raise
            sleep(delay)


def collection(client):
    def page(number):
        query = urlencode({"page": number, "per_page": 100, "orderby": "id", "order": "asc", "_fields": FIELDS})
        data, headers, _, _ = client.get(f"{API}?{query}")
        return json.loads(data), int(headers["X-WP-Total"]), int(headers["X-WP-TotalPages"])

    records, total, pages = page(1)
    for number in range(2, pages + 1):
        batch, current_total, current_pages = page(number)
        if (current_total, current_pages) != (total, pages):
            raise ValueError("Public catalogue changed size during enumeration. Re-run the audit.")
        records.extend(batch)
    if len(records) != total or len({rec["id"] for rec in records}) != total:
        raise ValueError(f"Catalogue returned {len(records)} records for {total} advertised IDs")

    by_url = {}
    for record in records:
        url = urlsplit(record["link"])
        if url.scheme != "https" or url.netloc != urlsplit(SITE).netloc or not re.fullmatch(r"/movies/[^/]+/?", url.path):
            raise ValueError(f"Unexpected movie permalink for record {record['id']}: {record['link']}")
        by_url.setdefault(SITE + url.path.rstrip("/") + "/", []).append(record)
    return by_url, total


@dataclass
class Node:
    tag: str
    attrs: dict
    parts: list = field(default_factory=list)

    def classes(self):
        return self.attrs.get("class", "").split()

    def walk(self):
        yield self
        for item in self.parts:
            if isinstance(item, Node):
                yield from item.walk()

    def text(self):
        def content(node):
            for part in node.parts:
                if isinstance(part, str):
                    yield part
                else:
                    yield from content(part)
        return " ".join(" ".join(content(self)).split())


class FilmMarkup(HTMLParser):
    def __init__(self, document):
        super().__init__()
        self.root = None
        self.stack = []
        self.hidden = None
        self.script_ids = set()
        self.robots = ""
        self.feed(document)
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = {name: value or "" for name, value in attrs}
        if tag == "script" and attrs.get("id"):
            self.script_ids.add(attrs["id"])
        if tag == "meta" and attrs.get("name", "").casefold() == "robots":
            self.robots = attrs.get("content", "")
        if tag in {"script", "style"}:
            self.hidden = tag
            return
        if self.root is None and (tag == "main" or {"dz-film", "cd"}.intersection(attrs.get("class", "").split())):
            self.root = Node(tag, attrs)
            self.stack.append(self.root)
            return
        if self.stack:
            node = Node(tag, attrs)
            self.stack[-1].parts.append(node)
            if tag not in VOID:
                self.stack.append(node)

    def handle_endtag(self, tag):
        if tag == self.hidden:
            self.hidden = None
            return
        for index in range(len(self.stack) - 1, -1, -1):
            if self.stack[index].tag == tag:
                del self.stack[index:]
                return

    def handle_data(self, data):
        if self.stack and self.hidden is None:
            self.stack[-1].parts.append(data)


def with_class(node, name):
    return [child for child in node.walk() if name in child.classes()]


def lookup_id(node, name):
    return next((child for child in node.walk() if child.attrs.get("id") == name), Node("", {}))


def resolve_url(base, value):
    try:
        return urljoin(base, value)
    except ValueError:
        return ""


def links(node, base):
    return [(resolve_url(base, child.attrs["href"]), child.text()) for child in node.walk()
            if child.tag == "a" and child.attrs.get("href") not in {None, "", "#"}]


def image_sources(node, base):
    return list(dict.fromkeys(source for child in node.walk() if child.tag == "img"
                              and (source := resolve_url(base, child.attrs.get("src") or child.attrs.get("data-src", "")))
                              and source != base))


def http_target(url):
    try:
        parts = urlsplit(url)
    except ValueError:
        return False
    return parts.scheme in {"https", "http"} and parts.hostname and not parts.username


def actual_poster(url):
    return bool(http_target(url) and not re.search(
        r"ytimg\.com/|img\.youtube\.com/|/\w*placeholder|/site-icon|/default-(?:poster|image)|/no-poster|/blank\.", url, re.I
    ))


def youtube_id(url):
    p = urlsplit(url)
    host = (p.hostname or "").removeprefix("www.").removeprefix("m.")
    segments = p.path.strip("/").split("/")
    if host == "youtu.be":
        video = segments[0]
    elif host in {"youtube.com", "youtube-nocookie.com"} and segments == ["watch"]:
        video = parse_qs(p.query).get("v", [""])[0]
    elif host in {"youtube.com", "youtube-nocookie.com"} and len(segments) == 2 and segments[0] in {
        "embed", "shorts", "live", "v",
    }:
        video = segments[1]
    else:
        return ""
    return video if re.fullmatch(r"[\w-]{11}", video) else ""


def usable_trailer(url):
    if not http_target(url) or not urlsplit(url).path.strip("/"):
        return False
    host = urlsplit(url).hostname
    if host in {"youtube.com", "youtube-nocookie.com", "youtu.be"} or host.endswith((".youtube.com", ".youtube-nocookie.com")):
        return bool(youtube_id(url))
    return not urlsplit(url).fragment


def person_link(url, base):
    if not http_target(url):
        return False
    target = urlsplit(url)
    return target.netloc == urlsplit(base).netloc and bool(re.fullmatch(r"/people/[^/]+/?", target.path))


def filter_link(url, role):
    target = urlsplit(url)
    return target.path.startswith(f"/film-{role}/") or (
        target.path == "/movies/" and f"tfbz_{role}" in parse_qs(target.query)
    )


def year_link(url):
    target = urlsplit(url)
    if re.fullmatch(r"/film-year/\d{4}/?", target.path):
        return True
    years = parse_qs(target.query).get("tfbz_year", [])
    return target.path == "/movies/" and len(years) == 1 and bool(re.fullmatch(r"\d{4}", years[0]))


def credits(root, base):
    result = []
    for row in (child for child in root.walk() if child.tag == "li"):
        names = with_class(row, "tfbz-credit-name")
        roles = [child for child in row.walk() if child.tag == "small"]
        if "cd-credit-entry" in row.classes():
            names = [child for child in row.walk() if child.tag == "strong"]
            roles = with_class(row, "cd-credit-role")
        if not names:
            continue
        person = next((url for url, _ in links(row, base) if person_link(url, base)), "")
        result.append({"name": names[0].text(), "roles": " · ".join(role.text() for role in roles), "person_url": person,
                       "portraits": image_sources(row, base)})
    return result


def matching_provider(url):
    host = urlsplit(url).hostname or ""
    return http_target(url) and any(host == provider or host.endswith("." + provider) for provider in PROVIDERS)


def inspect(document, base, rec):
    page = FilmMarkup(document)
    if page.root is None:
        raise ValueError("Response has no film content area")
    candidate = next((node for node in with_class(page.root, "cd") if node.attrs.get("id") == "cinema-dossier"), None)
    root = candidate or next(iter(with_class(page.root, "dz-film")), None)
    if root is None:
        raise ValueError("Response has no supported movie template")
    prefix = "cd" if candidate else "dz"
    server_title = next((item.text() for item in root.walk() if item.tag == "h1"), "")
    description_class = "cd-summary" if candidate else "dz-syn"
    description = next((item.text() for item in with_class(root, description_class)), "")
    if description in {"Synopsis pending.", "Description pending."}:
        description = ""

    poster_class = "cd-artwork" if candidate else "dz-poster"
    poster_images = list(dict.fromkeys(url for slot in with_class(root, poster_class) for url in image_sources(slot, base)))
    server_posters = [url for url in poster_images if actual_poster(url)]
    meta = rec.get("meta") or {}
    poster_metadata = meta.get("tfbz_poster_url") or ""
    trailers = list(dict.fromkeys(url for slot in with_class(root, f"{prefix}-trailer") for url, _ in links(slot, base)))
    if not trailers:
        trailers = list(dict.fromkeys(url for url, label in links(root, base) if "trailer" in label.casefold()))
    trailer_hrefs = [url for url in trailers if usable_trailer(url) and url != base]

    cast_node = lookup_id(root, f"{prefix}-cast")
    credit_rows = credits(cast_node, base)
    credit_groups = {label.text().casefold() for group in with_class(cast_node, "cd-credit-group")
                     if with_class(group, "cd-credit-entry") for label in group.walk() if label.tag == "h3"}
    cast_taxonomy = sorted({url for url, _ in links(cast_node, base) if filter_link(url, "actor")})
    detail_node = lookup_id(root, f"{prefix}-details")
    crew_taxonomy = sorted({url for section in (cast_node, detail_node) for url, _ in links(section, base)
                            if filter_link(url, "director")})
    credit_term_links = [url for slot in with_class(cast_node, "dz-people") for url, _ in links(slot, base)
                         if re.match(r"/film-(?:actor|director)/", urlsplit(url).path)]
    year_nodes = with_class(root, "cd-meta" if candidate else "dz-year")
    year_labels = [(url, label) for node in year_nodes for url, label in links(node, base) if year_link(url)]
    year_links = sorted({url for url, _ in year_labels})
    server_year = next((label for _, label in year_labels if re.fullmatch(r"\d{4}", label)), "")
    if not candidate and not server_year:
        server_year = next((item.text() for item in year_nodes if item.text()), "")
    watch = lookup_id(root, f"{prefix}-watch")
    watch_class = "tfbz-streaming-providers" if candidate else "dz-ott"
    watch_text = next((item.text() for item in with_class(watch, watch_class)), "")
    ott_links = sorted({url for url, _ in links(watch, base) if matching_provider(url)})
    ott_pending = any(item.text() for item in with_class(watch, "dz-ott-none"))
    if candidate:
        ott_pending = "no verified streaming link" in watch.text().casefold()

    youtube_ids = {video_id for url in trailer_hrefs if (video_id := youtube_id(url))}
    trailer_player = "tfbz-mv2-tpl-js" in page.script_ids and bool(youtube_ids)
    if candidate:
        trailer_player = (
            "tfbz-cinema-dossier-candidate-js" in page.script_ids and bool(with_class(root, "cd-dialog"))
            and any(item.attrs.get("data-video") in youtube_ids for item in with_class(root, "cd-trailer"))
        )

    return {
        "robots": page.robots,
        "template": "cinema-dossier" if candidate else "dz-film",
        "server": {
            "title": server_title,
            "description": description,
            "poster_urls": server_posters,
            "poster_placeholders": [url for url in poster_images if url not in server_posters],
            "trailer_hrefs": trailer_hrefs,
            "ignored_trailer_targets": [url for url in trailers if url not in trailer_hrefs],
            "cast": bool(cast_taxonomy or "cast" in credit_groups or any(CAST_ROLE.search(row["roles"]) for row in credit_rows)),
            "crew": bool(crew_taxonomy or "crew" in credit_groups or any(CREW_ROLE.search(row["roles"]) for row in credit_rows)),
            "credits": credit_rows,
            "person_urls": sorted({url for url, _ in links(cast_node, base) if person_link(url, base)}),
            "actor_taxonomy_urls": cast_taxonomy,
            "director_taxonomy_urls": crew_taxonomy,
            "portrait_urls": image_sources(cast_node, base),
            "year": server_year,
            "year_urls": year_links,
            "ott_text": watch_text,
            "ott_urls": ott_links,
            "ott_pending_notice": ott_pending,
        },
        "metadata": {
            "featured_media": rec.get("featured_media"),
            "poster_url": poster_metadata,
            "poster_url_is_image_candidate": actual_poster(poster_metadata),
            "trailer_url": meta.get("tfbz_trailer_url"),
            "year_term_ids": rec.get("film_years", []),
            "actor_term_ids": rec.get("film_actors", []),
            "director_term_ids": rec.get("film_directors", []),
            "ott_status": meta.get("tfbz_ott_status"),
        },
        "javascript_candidates": {
            "trailer_player": trailer_player,
            "cast_terms_may_resolve_to_portraits_or_people": not candidate and "tfbz-dz-cast-photos" in page.script_ids
                and bool(credit_term_links),
            "generated_title_card": not candidate and "tfbz-titlecard-v1" in page.script_ids and not poster_images,
        },
    }


def audit(client, job):
    url, records = job
    rec = records[0]
    result = {"ids": [row["id"] for row in records], "url": url,
              "catalogue_title": unescape(rec["title"]["rendered"]), "slug": rec["slug"]}
    try:
        body, _, status, final_url = client.get(url)
        result.update(http_status=status, final_url=final_url)
        result.update(inspect(body.decode("utf-8", errors="replace"), final_url, rec))
    except HTTPError as error:
        result.update(http_status=error.code, final_url=error.url, error=str(error))
    except (URLError, TimeoutError, ConnectionError, EOFError, IncompleteRead, BadGzipFile, ValueError, RecursionError) as error:
        result["error"] = str(error)
    return result


def trailer_check(client, trailer):
    video = youtube_id(trailer)
    probe = "https://www.youtube.com/oembed?" + urlencode({"url": trailer, "format": "json"}) if video else trailer
    try:
        _, _, status, final_url = client.get(probe, limit=2048)
        return {"state": "endpoint_responded", "http_status": status, "final_url": final_url}
    except HTTPError as error:
        state = "not_found" if error.code in {404, 410} else "verification_blocked_or_failed"
        return {"state": state, "http_status": error.code, "error": str(error)}
    except (URLError, TimeoutError, ConnectionError, EOFError, IncompleteRead, BadGzipFile) as error:
        return {"state": "verification_blocked_or_failed", "error": str(error)}


def rendered_gaps(row):
    if row.get("http_status") != 200 or "server" not in row:
        return ["unavailable_movie_page"]
    server = row["server"]
    missing = [key for key in ("title", "description", "poster_urls", "trailer_hrefs", "cast", "crew", "year_urls")
               if not server[key]]
    credits = server["credits"]
    if not credits:
        return missing + ["no_individual_credit_rows"]
    if any(not credit["person_url"] for credit in credits):
        missing.append("credit_profile_links")
    if any(not credit["portraits"] for credit in credits):
        missing.append("credit_portrait_markup")
    return missing


def summarize(rows):
    coverage = Counter({key: 0 for key in (
        "parsed_film_pages", "failed_or_unparsed_pages", "title", "short_description", "real_poster_markup",
        "poster_metadata_only", "valid_trailer_href", "trailer_endpoint_responded", "cast", "crew", "cast_and_crew",
        "person_links", "portrait_markup", "year", "year_links", "ott_text", "ott_links", "noindex",
        "javascript_trailer_candidate", "javascript_people_candidate", "generated_title_card_candidate",
        "pages_with_credit_entries", "credit_entries", "credit_entries_with_profile", "credit_entries_with_portrait",
        "credit_entries_with_profile_and_portrait", "all_credit_entries_have_both", "complete_movie_markup",
    )})
    for row in rows:
        if "server" not in row:
            coverage["failed_or_unparsed_pages"] += 1
            continue
        coverage["parsed_film_pages"] += 1
        s = row["server"]
        j = row["javascript_candidates"]
        credits = s["credits"]
        with_both = sum(bool(credit["person_url"] and credit["portraits"]) for credit in credits)
        coverage["credit_entries"] += len(credits)
        coverage["credit_entries_with_profile"] += sum(bool(credit["person_url"]) for credit in credits)
        coverage["credit_entries_with_portrait"] += sum(bool(credit["portraits"]) for credit in credits)
        coverage["credit_entries_with_profile_and_portrait"] += with_both
        flags = {
            "title": s["title"], "short_description": s["description"], "real_poster_markup": s["poster_urls"],
            "poster_metadata_only": not s["poster_urls"] and row["metadata"]["poster_url_is_image_candidate"],
            "valid_trailer_href": s["trailer_hrefs"],
            "trailer_endpoint_responded": any(x["state"] == "endpoint_responded"
                                              for x in row.get("trailer_checks", {}).values()),
            "cast": s["cast"], "crew": s["crew"], "cast_and_crew": s["cast"] and s["crew"],
            "person_links": s["person_urls"], "portrait_markup": s["portrait_urls"],
            "year": s["year"], "year_links": s["year_urls"], "ott_text": s["ott_text"], "ott_links": s["ott_urls"],
            "noindex": "noindex" in row["robots"].casefold(), "javascript_trailer_candidate": j["trailer_player"],
            "javascript_people_candidate": j["cast_terms_may_resolve_to_portraits_or_people"],
            "generated_title_card_candidate": j["generated_title_card"],
            "pages_with_credit_entries": bool(credits),
            "all_credit_entries_have_both": bool(credits) and with_both == len(credits),
            "complete_movie_markup": not rendered_gaps(row),
        }
        for key, present in flags.items():
            coverage[key] += bool(present)
    return dict(coverage)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="JSON report path")
    parser.add_argument("--limit", type=int, help="Inspect the first N unique movie URLs only")
    parser.add_argument("--workers", type=int, choices=range(1, 13), default=5, metavar="1–12")
    parser.add_argument("--interval", type=float, default=0.20, help="Minimum seconds between request starts")
    parser.add_argument("--timeout", type=float, default=18, help="Request timeout in seconds")
    parser.add_argument("--retries", type=int, default=3, help="Retries for transient request failures")
    parser.add_argument("--probe-trailers", action="store_true", help="Probe each unique trailer endpoint once")
    parser.add_argument("--require-complete-markup", action="store_true", help="Exit 3 if any movie lacks a required rendered field")
    args = parser.parse_args()
    if (args.limit is not None and args.limit < 1) or args.interval < 0 or args.timeout <= 0 or args.retries < 0:
        parser.error("Use a positive limit and timeout and nonnegative interval and retries")
    if args.require_complete_markup and args.limit is not None:
        parser.error("--require-complete-markup requires the entire public catalogue")

    client = Client(args.interval, args.retries, args.timeout)
    started = datetime.now(timezone.utc).isoformat(timespec="seconds")
    try:
        by_url, total = collection(client)
    except (URLError, TimeoutError, ConnectionError, EOFError, IncompleteRead, BadGzipFile, ValueError) as error:
        parser.exit(2, f"Catalogue enumeration failed: {error}\n")
    jobs = list(by_url.items())[:args.limit]
    print(f"Catalogue lists {total} records and {len(by_url)} unique permalinks. Auditing {len(jobs)} URLs.", flush=True)
    rows = []
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        for row in pool.map(lambda job: audit(client, job), jobs):
            rows.append(row)
            if len(rows) % 100 == 0:
                print(f"Fetched {len(rows)}/{len(jobs)} movie pages", flush=True)
        if args.probe_trailers:
            trailers = sorted({url for row in rows for url in row.get("server", {}).get("trailer_hrefs", [])})
            print(f"Probing {len(trailers)} unique trailer endpoints.", flush=True)
            checks = dict(zip(trailers, pool.map(lambda url: trailer_check(client, url), trailers)))
            for row in rows:
                row["trailer_checks"] = {url: checks[url] for url in row.get("server", {}).get("trailer_hrefs", [])}
    coverage = summarize(rows)
    for row in rows:
        row["rendered_gaps"] = rendered_gaps(row)
    report = {
        "started_utc": started,
        "finished_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "catalogue_endpoint": API,
        "catalogue_records": total,
        "unique_permalinks": len(by_url),
        "selected_permalinks": len(jobs),
        "all_permalinks_selected": len(jobs) == len(by_url),
        "trailer_probes_enabled": args.probe_trailers,
        "template_counts": dict(Counter(row.get("template", "unparsed") for row in rows)),
        "method": {
            "server": "First-party film markup from each anonymous GET. Images and internal link URLs are detected in markup; their destination responses are not probed.",
            "javascript_candidates": "Observed script and an eligible markup input. Scripts were not executed; these are not confirmations of browser behavior.",
            "real_poster_markup": "Image source in the movie poster slot, excluding title cards, site icons and video thumbnails. Artwork rights, accuracy and rendering were not tested.",
            "trailers": "Valid HTTP video targets in the delivered HTML, which may be style-hidden before the JavaScript player runs. With probes enabled, YouTube oEmbed or the other host endpoint is checked, without asserting playback or regional availability.",
            "ott_links": "Clickable known streaming-provider URLs in the Where to watch section. Provider text without an anchor is counted separately.",
            "complete_movie_markup": "Checks the delivered title, synopsis, poster, trailer target, cast, crew, linked year and a profile link and image for each visible credit entry. Asset rights and accuracy, circle shape and playback require separate evidence.",
        },
        "coverage": coverage,
        "pages": rows,
    }
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(coverage, indent=2), flush=True)
    if args.require_complete_markup and (len(rows) != total or coverage["complete_movie_markup"] != total):
        return 3
    return int(bool(coverage["failed_or_unparsed_pages"]))


if __name__ == "__main__":
    sys.exit(main())
