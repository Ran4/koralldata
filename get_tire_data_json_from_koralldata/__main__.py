#!/usr/bin/env python3
import json
import os
import sys

import requests

from .query_templating import TIRE_TYPES, get_query_for_tire_type

DATA_DIR = "data"


def raw_json_path(slag: str) -> str:
    return os.path.join(DATA_DIR, f"raw_tire_data_{slag}.json")


def get_data_dict(slag: str):
    response = requests.post(
        "http://shop.koralldata.se/WebServiceDispatcher.wso/CallAction/JSON",
        headers={
            "User-Agent": "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0",
            "Accept": "*/*",
            "Accept-Language": "sv-SE,sv;q=0.8,en-US;q=0.5,en;q=0.3",
            "Accept-Encoding": "gzip, deflate",
            "Referer": "http://shop.koralldata.se/index.html?ID=SKANSTULL",
            "Content-Type": "application/json",
            "Origin": "http://shop.koralldata.se",
            "Connection": "keep-alive",
            "Cookie": "dfWebApp=D022FE1D-2A68-4E92-8318-588204DCCC7B",
        },
        json=get_query_for_tire_type(slag),
        # This runs unattended, so never hang forever: (connect, read) seconds.
        timeout=(30, 600),
    )

    if response.status_code != 200:
        raise Exception((response.status_code, response.text))

    return response.json()


def get_tire_names(data_dict) -> list[str]:
    tires = data_dict["Header"]["aActions"][1]["tData"]["c"]
    assert isinstance(tires, list), tires

    return [tire_data["c"][2]["c"][0]["c"][0]["v"] for tire_data in tires]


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
    data_dict = get_data_dict(slag)

    try:
        tire_count = len(get_tire_names(data_dict))
        applied_types = get_applied_tire_types(data_dict)
    except (KeyError, IndexError, TypeError, AssertionError) as e:
        sys.exit(f"Unexpected response from Koralldata for {slag}: {e!r}")

    if tire_count == 0:
        sys.exit(
            f"Koralldata returned no tires for {slag}. The captured session has"
            " probably expired: paste a new capture into requestbody.json."
        )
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
            f.write(json.dumps(data_dict, indent=4))

    for slag in TIRE_TYPES:
        raw_path = raw_json_path(slag)
        if os.path.exists(raw_path):
            os.replace(raw_path, raw_path + ".bak")
        os.replace(raw_path + ".tmp", raw_path)
        print(f"Wrote {raw_path}")


if __name__ == "__main__":
    main()
