import json
from pathlib import Path
import unittest

from validate import CatalogueError, unique_keys, validate


class CatalogueTest(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(Path(__file__).with_name("example.json").read_text(encoding="utf-8"))
        town = self.data["states"][0]["districts"][0]["localities"][0]
        self.venue = town["theatres"][0]
        self.layout = self.venue["screens"][0]["layouts"][0]
        self.row = self.layout["rows"][0]

    def reject(self, message):
        with self.assertRaisesRegex(CatalogueError, message):
            validate(self.data)

    def test_example_with_two_states_and_a_multiplex(self):
        self.assertEqual(len(self.data["states"]), 2)
        validate(self.data)

    def test_duplicate_json_field(self):
        with self.assertRaisesRegex(CatalogueError, "duplicate field"):
            json.loads('{"rows": [], "rows": []}', object_pairs_hook=unique_keys)

    def test_state_identity(self):
        self.data["states"][0]["name"] = "Telangana"
        self.reject("expected IN-AP")

    def test_duplicate_venue_id(self):
        self.venue["id"] = self.data["states"][0]["id"]
        self.reject("duplicate value")

    def test_missing_locality_branch(self):
        del self.data["states"][0]["districts"][0]["localities"]
        self.reject("localities")

    def test_invalid_pin(self):
        self.venue["pin"] = "50O001"
        self.reject("six-digit PIN")

    def test_missing_source(self):
        del self.layout["source"]
        self.reject("source")

    def test_actual_calendar_date(self):
        self.layout["effective_from"] = "2026-02-30"
        self.reject("effective_from")

    def test_fictional_venue_with_real_plan_claim(self):
        self.layout["source"]["kind"] = "operator"
        self.reject("fictional venue")

    def test_aisles_excluded_from_row_capacity(self):
        self.row["capacity"] = len(self.row["positions"])
        self.reject("counted 3 seats")

    def test_screen_total(self):
        self.layout["capacity"] += 1
        self.reject("counted 5 seats")

    def test_duplicate_row(self):
        self.layout["rows"][1]["label"] = self.row["label"]
        self.reject("duplicate value")

    def test_duplicate_seat_id_across_rows(self):
        self.layout["rows"][1]["positions"][0]["id"] = self.row["positions"][0]["id"]
        self.reject("duplicate value")

    def test_duplicate_seat_label_in_a_row(self):
        self.row["positions"][1]["label"] = self.row["positions"][0]["label"]
        self.reject("duplicate value")

    def test_aisle_with_seat_identifier(self):
        self.row["positions"][2]["id"] = "extra-seat"
        self.reject("aisles and gaps")

    def test_unknown_position_type(self):
        self.row["positions"][2]["type"] = "?"
        self.reject("unknown position")


if __name__ == "__main__":
    unittest.main()
