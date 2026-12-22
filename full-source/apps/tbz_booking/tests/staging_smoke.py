"""Check a disposable TBZ demo's REST API. This leaves two demo seats booked."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen


def run(base):
    def request(path, body=None):
        parts = urlsplit(base)
        query = dict(parse_qsl(parts.query))
        if "rest_route" in query:
            query["rest_route"] = query["rest_route"].rstrip("/") + "/" + path
            url = urlunsplit(parts._replace(query=urlencode(query)))
        else:
            url = urlunsplit(parts._replace(path=parts.path.rstrip("/") + "/" + path))
        req = Request(
            url,
            data=json.dumps(body).encode() if body is not None else None,
            headers={"Content-Type": "application/json", "Accept": "application/json"},
        )
        try:
            with urlopen(req, timeout=20) as response:
                return response.status, json.load(response)
        except HTTPError as error:
            return error.code, json.load(error)

    def success(path, body=None):
        code, reply = request(path, body)
        if not 200 <= code < 300:
            raise RuntimeError(f"{path}: unexpected HTTP {code}")
        return reply

    shows = success("shows")["shows"]
    for show in shows:
        seat_path = f"shows/{show['id']}/seats"
        free = [seat["id"] for seat in success(seat_path)["seats"] if seat["status"] == "available"]
        if len(free) >= 2:
            break
    else:
        raise RuntimeError("The disposable site needs a demo show with at least two free seats.")

    ids = free[:2]
    body = {"showId": show["id"], "seats": ids}
    with ThreadPoolExecutor(max_workers=2) as pool:
        replies = list(pool.map(lambda _: request("holds", body), range(2)))
    winners = [payload for code, payload in replies if 200 <= code < 300]
    assert len(winners) == 1 and any(code == 409 for code, _ in replies), "Expected one hold and one conflict"
    token = winners[0]["token"]
    assert winners[0]["expiresAt"], "Hold missing expiry"
    confirm = success("confirm", {"token": token})
    repeated = success("confirm", {"token": token})
    assert repeated == confirm, "Confirmation retry changed the receipt"
    assert confirm["reference"] and set(confirm["seats"]) == set(ids), "Receipt mismatch"
    assert str(confirm["showId"]) == str(show["id"]), "Receipt show mismatch"
    current = {seat["id"]: seat["status"] for seat in success(seat_path)["seats"]}
    assert all(current[seat] == "booked" for seat in ids), "Confirmed seats missing"
    assert request("holds", body)[0] == 409, "Booked seats could be held again"
    print("PASS: discovery, seat map, competing holds, confirmation, receipt and availability.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", help="REST base, e.g. https://staging.example/wp-json/tbz/v1/")
    parser.add_argument("--disposable-demo", action="store_true", required=True,
                        help="Confirm this is a disposable test site with synthetic seats.")
    run(parser.parse_args().base)
