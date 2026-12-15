#!/usr/bin/env python3
import json
import os
import sys

from .koralldata_shop import fetch_tire_list

DATA_DIR = "data"

# The values of the shop's "Ange typ" dropdown that we fetch, and the season that
# their tires get in the DB (the page knows these three). The dropdown also has
# LLS, LLD and LLF (light truck: summer, studded, friction) and MC (motorcycle).
TIRE_TYPES = {
    "PVS": "summer",
    "PVD": "studded",
    "PVF": "friction",
}


def raw_json_path(slag: str) -> str:
    return os.path.join(DATA_DIR, f"raw_tire_data_{slag}.json")


def get_tire_rows(data_dict) -> list:
    """The rows that the answer fills the list of tires with."""
    for action in data_dict["Header"]["aActions"]:
        if action["sName"] == "gridRefresh" and action["sTarget"].endswith(
            ".oArtikelGrid"
        ):
            return action["tData"]["c"]
    raise KeyError("gridRefresh of oArtikelGrid")


def get_applied_tire_types(data_dict) -> set[str]:
    """The tire type(s) the server says this response was produced for."""
    return {
        prop["sV"]
        for synced_object in data_dict["Header"]["aSyncProps"]
        for prop in synced_object["aP"]
        if prop["sN"] == "psSlag"
    }


def fetch_dump(slag: str):
    """Fetch the dump for one tire type; exit unless it is a usable one.

    A request can succeed and still carry no tires at all, or tires of another
    type than the one asked for, so a 200 alone proves nothing.
    """
    data_dict = fetch_tire_list(slag)

    try:
        tire_count = len(get_tire_rows(data_dict))
        applied_types = get_applied_tire_types(data_dict)
    except (KeyError, IndexError, TypeError) as e:
        sys.exit(f"Unexpected response from Koralldata for {slag}: {e!r}")

    if tire_count == 0:
        sys.exit(f"Koralldata returned no tires for {slag}")
    if applied_types != {slag}:
        sys.exit(
            f"Asked Koralldata for {slag} tires, but it answered for"
            f" {sorted(applied_types)}: not saving that as {slag}."
        )

    print(f"Got {tire_count} tires")
    return data_dict


def main():
    os.makedirs(DATA_DIR, exist_ok=True)

    # Fetch every type before replacing anything, so that a failed fetch
    # leaves the previous dumps (and the DB built from them) as they were.
    for slag, description in TIRE_TYPES.items():
        print(f"Fetching {description} tires ({slag}) from Koralldata...")
        data_dict = fetch_dump(slag)
        with open(raw_json_path(slag) + ".tmp", "w") as f:
            json.dump(data_dict, f)

    for slag in TIRE_TYPES:
        raw_path = raw_json_path(slag)
        if os.path.exists(raw_path):
            os.replace(raw_path, raw_path + ".bak")
        os.replace(raw_path + ".tmp", raw_path)
        print(f"Wrote {raw_path}")


if __name__ == "__main__":
    main()
