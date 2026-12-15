"""Saved tire setups per car: the API behind "Ladda bil" on the page.

A car has any number of setups. A setup is either four tires of one size, or two
sizes: front and rear ("staggered"). Everything is kept in cars.json, which is the
user's own data and not something that can be fetched again.
"""

import json
import os
import threading
from typing import Annotated, Optional

from fastapi import APIRouter
from pydantic import BaseModel, Field, StringConstraints

CARS_PATH = "cars.json"

router = APIRouter()

# Requests are handled in several threads; only one may change the file at a time.
lock = threading.Lock()


class Size(BaseModel):
    width: int = Field(gt=0)
    profile: int = Field(gt=0)
    diameter: int = Field(gt=0)


class Setup(BaseModel):
    front: Size
    rear: Optional[Size] = None  # None: the same size on all four wheels


class CarSetup(BaseModel):
    car: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)
    ]
    setup: Setup


def read_cars() -> list[dict]:
    if not os.path.exists(CARS_PATH):
        return []
    with open(CARS_PATH, encoding="utf-8") as f:
        return json.load(f)


def write_cars(cars: list[dict]):
    # Replace the file in one go, so that it is never left half-written
    tmp_path = CARS_PATH + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(cars, f, ensure_ascii=False, indent=2)
    os.replace(tmp_path, CARS_PATH)


def find_car(cars: list[dict], name: str) -> Optional[dict]:
    return next((c for c in cars if c["name"].casefold() == name.casefold()), None)


@router.get("/api/cars")
def get_cars():
    """All cars, as [{name, setups: [{front, rear}]}]."""
    return read_cars()


@router.post("/api/cars/setups")
def save_setup(new: CarSetup):
    """Save a setup for a car, which is created if it is new. Returns all cars."""
    setup = new.setup.model_dump()

    with lock:
        cars = read_cars()
        car = find_car(cars, new.car)
        if car is None:
            car = {"name": new.car, "setups": []}
            cars.append(car)
        if setup not in car["setups"]:
            car["setups"].append(setup)
        write_cars(cars)
    return cars


@router.delete("/api/cars/setups")
def delete_setup(old: CarSetup):
    """Delete a setup, and the car too if it was the last one. Returns all cars."""
    setup = old.setup.model_dump()

    with lock:
        cars = read_cars()
        car = find_car(cars, old.car)
        if car is not None:
            car["setups"] = [s for s in car["setups"] if s != setup]
            cars = [c for c in cars if c["setups"]]
            write_cars(cars)
    return cars
