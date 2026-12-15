#!/usr/bin/env python3
import json
import os
import re
import sqlite3
import sys
from typing import Optional

from get_tire_data_json_from_koralldata.__main__ import TIRE_TYPES, raw_json_path

DATA_DIR = "data"
DB_PATH = os.path.join(DATA_DIR, "tire_data.db")

# Narrower tires than this (in mm) are of no interest: they are left out of the DB.
MIN_WIDTH = 165

def extract_tire_dimensions(tire_name: str) -> Optional[dict]:
    """Extract width, profile, and diameter from tire name."""
    # Pattern: width/profile R diameter (e.g., "235/35 R19")
    pattern = r'(\d{2,3})/(\d{2})\s*[RD]\s*(\d{2})'
    match = re.search(pattern, tire_name)

    if match:
        return {
            "width": int(match.group(1)),
            "profile": int(match.group(2)),
            "diameter": int(match.group(3)),
            "full_name": tire_name.strip()
        }
    return None

def extract_tire_strings(obj, results=None):
    """Recursively extract all strings that look like tire names from JSON structure."""
    if results is None:
        results = []

    if isinstance(obj, dict):
        # Check if this is a "v" field with tire data
        if "v" in obj and isinstance(obj["v"], str):
            v = obj["v"].strip()
            # Check if it looks like a tire name (contains width/profile pattern)
            if re.search(r'\d{2,3}/\d{2}\s*[RD]\s*\d{2}', v):
                results.append(v)

        # Recurse into all values
        for value in obj.values():
            extract_tire_strings(value, results)

    elif isinstance(obj, list):
        for item in obj:
            extract_tire_strings(item, results)

    return results

def main():
    # One dump per tire type, all merged into one DB. Which dump a tire comes from
    # tells its season; its name does not always do that.
    tire_names = []  # (name, season)
    for slag, season in TIRE_TYPES.items():
        path = raw_json_path(slag)
        if not os.path.exists(path):
            sys.exit(f"{path} is missing: fetch it first (make raw_tire_data.json)")

        print(f"Loading {path}...")
        with open(path, 'r', encoding='utf-8') as f:
            data = json.load(f)

        print("Extracting tire names...")
        tire_names += [(name, season) for name in extract_tire_strings(data)]
    print(f"Found {len(tire_names)} tire name entries")

    print("Parsing tire dimensions...")
    tire_list = []
    seen = set()  # Track unique combinations

    for tire_name, season in tire_names:
        tire_info = extract_tire_dimensions(tire_name)
        if tire_info and tire_info["width"] >= MIN_WIDTH:
            # The shop has the odd studded tire among the friction tires
            tire_info["season"] = "studded" if "dubb" in tire_name.lower() else season

            # Create a unique key to avoid duplicates
            key = (tire_info["width"], tire_info["profile"], tire_info["diameter"], tire_info["full_name"])
            if key not in seen:
                seen.add(key)
                tire_list.append(tire_info)

    print(f"Parsed {len(tire_list)} unique tires of width {MIN_WIDTH} or more")
    if not tire_list:
        sys.exit(f"No tires found in the dumps: leaving {DB_PATH} as it is")

    # Sort by width, profile, diameter
    tire_list.sort(key=lambda x: (x["width"], x["profile"], x["diameter"], x["full_name"]))

    # Save to SQLite database
    print("\nSaving to SQLite database...")
    os.makedirs(DATA_DIR, exist_ok=True)
    # Build next to the real DB and swap it in at the end, so the DB on disk
    # is always a complete one, even if this is interrupted halfway.
    tmp_db_path = DB_PATH + ".tmp"
    conn = sqlite3.connect(tmp_db_path)
    cursor = conn.cursor()

    # Rebuild from scratch so the DB reflects exactly the latest dump
    # (no stale/accumulated tires from previous fetches).
    cursor.execute('DROP TABLE IF EXISTS tires')

    # Create table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS tires (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            width INTEGER NOT NULL,
            profile INTEGER NOT NULL,
            diameter INTEGER NOT NULL,
            full_name TEXT NOT NULL,
            season TEXT NOT NULL,
            UNIQUE(width, profile, diameter, full_name)
        )
    ''')

    # Insert data
    cursor.executemany(
        'INSERT OR IGNORE INTO tires (width, profile, diameter, full_name, season) VALUES (?, ?, ?, ?, ?)',
        [(t['width'], t['profile'], t['diameter'], t['full_name'], t['season']) for t in tire_list]
    )

    conn.commit()
    print(f"Saved {cursor.rowcount} tires to {DB_PATH}")

    # Show some stats
    cursor.execute('SELECT COUNT(*) FROM tires')
    total = cursor.fetchone()[0]
    print(f"Total tires in database: {total}")

    conn.close()
    os.replace(tmp_db_path, DB_PATH)

    # Show some examples
    print("\nFirst 5 examples:")
    for tire in tire_list[:5]:
        print(tire)

if __name__ == "__main__":
    main()
