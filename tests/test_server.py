"""Tests of the Python side: the saved cars, and the season of each tire in the DB."""

import json
import os
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

from pydantic import ValidationError

import cars
import create_db_from_tire_data_json
import serve
from get_tire_data_json_from_koralldata.__main__ import raw_json_path

FRONT = {"width": 225, "profile": 45, "diameter": 18}
REAR = {"width": 255, "profile": 40, "diameter": 18}
SAME = {"front": FRONT, "rear": None}
STAGGERED = {"front": FRONT, "rear": REAR}


def save(car, setup):
    return cars.save_setup(cars.CarSetup(car=car, setup=setup))


def delete(car, setup):
    return cars.delete_setup(cars.CarSetup(car=car, setup=setup))


class InEmptyDirectory(unittest.TestCase):
    """Runs in a directory of its own, so that no real data is touched."""

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(directory.name)


class SavedCars(InEmptyDirectory):
    def test_no_cars_at_first(self):
        self.assertEqual(cars.get_cars(), [])

    def test_one_car_can_have_several_setups(self):
        save("BMW 340i", SAME)
        save("BMW 340i", STAGGERED)
        save("Volvo V70", SAME)
        self.assertEqual(
            cars.get_cars(),
            [
                {"name": "BMW 340i", "setups": [SAME, STAGGERED]},
                {"name": "Volvo V70", "setups": [SAME]},
            ],
        )

    def test_the_same_setup_is_only_saved_once(self):
        save("BMW", SAME)
        self.assertEqual(save("bmw ", SAME), [{"name": "BMW", "setups": [SAME]}])

    def test_deleting_the_last_setup_deletes_the_car(self):
        save("BMW", SAME)
        save("BMW", STAGGERED)
        self.assertEqual(delete("BMW", SAME), [{"name": "BMW", "setups": [STAGGERED]}])
        self.assertEqual(delete("BMW", STAGGERED), [])
        self.assertEqual(cars.get_cars(), [])

    def test_deleting_what_is_not_there_changes_nothing(self):
        before = save("BMW", SAME)
        self.assertEqual(delete("BMW", STAGGERED), before)
        self.assertEqual(delete("Volvo", SAME), before)

    def test_a_nameless_car_or_impossible_size_is_refused(self):
        for car, setup in [
            ("  ", SAME),
            ("BMW", {"front": None}),
            ("BMW", {"front": {**FRONT, "width": 0}}),
        ]:
            with self.assertRaises(ValidationError):
                save(car, setup)

    def test_saving_at_the_same_time_loses_nothing(self):
        with ThreadPoolExecutor(8) as pool:
            list(pool.map(lambda i: save(f"Bil {i}", SAME), range(40)))
        self.assertEqual(len(cars.get_cars()), 40)


class FirstRefresh(InEmptyDirectory):
    """The server fetches when it starts, but not again at every hot reload."""

    NOW = 1_800_000_000

    def first_refresh(self, run_started_at, data_updated_at):
        if data_updated_at is not None:
            os.makedirs("data", exist_ok=True)
            open(serve.DB_PATH, "w").close()
            os.utime(serve.DB_PATH, (data_updated_at, data_updated_at))
        with (
            patch.dict(os.environ, {serve.RUN_STARTED_AT: str(run_started_at)}),
            patch("time.time", return_value=self.NOW),
        ):
            return serve.first_refresh_at()

    def test_at_once_when_there_is_no_data(self):
        self.assertEqual(self.first_refresh(self.NOW, None), self.NOW)

    def test_at_once_at_a_new_start_even_if_the_data_is_fresh(self):
        self.assertEqual(self.first_refresh(self.NOW - 1, self.NOW - 60), self.NOW)

    def test_four_days_after_the_last_one_at_a_hot_reload(self):
        self.assertEqual(
            self.first_refresh(self.NOW - 3600, self.NOW - 60),
            self.NOW - 60 + 4 * 24 * 60 * 60,
        )


class Seasons(InEmptyDirectory):
    def test_the_season_is_that_of_the_dump(self):
        dumps = {
            "PVS": ["225/45 R17 94Y Falken XL FK520"],
            "PVD": ["245/60 R18 MICHELIN 105T LATITUDE X-ICE NORTH 2+ dot-14"],
            # One without a tag in its name, and a studded one that the shop has here
            "PVF": [
                "245/40 R19 98V Continental WintContTS860S XL EVc FP SSR",
                "265/70R17 115S Sailun ICE BLAZER WST1 Dubbat (GG)",
            ],
        }
        os.mkdir("data")
        for slag, names in dumps.items():
            with open(raw_json_path(slag), "w") as f:
                json.dump([{"v": name} for name in names], f)

        create_db_from_tire_data_json.main()

        conn = sqlite3.connect("data/tire_data.db")
        self.addCleanup(conn.close)
        self.assertEqual(
            conn.execute("SELECT width, season FROM tires ORDER BY id").fetchall(),
            [(225, "summer"), (245, "friction"), (245, "studded"), (265, "studded")],
        )
