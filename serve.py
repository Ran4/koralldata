#!/usr/bin/env python3
import asyncio
import os
import sqlite3
import sys
import time
from contextlib import asynccontextmanager, suppress
from typing import Optional

from fastapi import FastAPI, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles


DB_PATH = "data/tire_data.db"

# Fresh data is fetched from Koralldata when the server starts, and then at
# this interval for as long as it keeps running.
REFRESH_INTERVAL_SECONDS = 4 * 24 * 60 * 60

# A refresh is the same two steps as `make raw_tire_data.json tire_data.db`.
# They run as separate processes, so that downloading and parsing the dumps
# never stalls the web server, and can be stopped when the server is.
REFRESH_STEPS = [
    (
        "Fetching from Koralldata",
        [sys.executable, "-m", "get_tire_data_json_from_koralldata"],
    ),
    ("Building the database", [sys.executable, "create_db_from_tire_data_json.py"]),
]

# Global in-memory database connection
db_conn = None

# Why the latest refresh failed, or None if it succeeded (or is yet to finish)
refresh_error = None


def load_database_to_memory():
    """Load the SQLite database from disk into memory."""
    # Create in-memory database
    memory_conn = sqlite3.connect(":memory:", check_same_thread=False)
    memory_conn.row_factory = sqlite3.Row

    if os.path.exists(DB_PATH):
        # Load from disk
        disk_conn = sqlite3.connect(DB_PATH)
        disk_conn.backup(memory_conn)
        disk_conn.close()
    else:
        # Nothing fetched yet: serve an empty list until the first refresh is in.
        memory_conn.execute(
            "CREATE TABLE tires (width INTEGER, profile INTEGER, diameter INTEGER, full_name TEXT)"
        )

    count = memory_conn.execute("SELECT COUNT(*) FROM tires").fetchone()[0]
    print(f"Loaded {count} tires into memory")
    return memory_conn


async def refresh_data():
    """Fetch fresh data from Koralldata, rebuild the DB and start serving it."""
    global db_conn

    for description, command in REFRESH_STEPS:
        process = await asyncio.create_subprocess_exec(*command)
        try:
            exit_code = await process.wait()
        except asyncio.CancelledError:
            # The server is shutting down: don't leave the step running.
            process.terminate()
            raise
        if exit_code != 0:
            raise RuntimeError(f"{description} failed (exit code {exit_code})")

    # The old connection is not closed here: a request may be in the middle of
    # a query on it. It closes by itself once nothing refers to it any more.
    db_conn = load_database_to_memory()


async def refresh_data_periodically():
    """Refresh the data now, and then every REFRESH_INTERVAL_SECONDS."""
    global refresh_error

    while True:
        try:
            await refresh_data()
            refresh_error = None
        except Exception as e:
            # Keep serving the data we have, and try again next time around.
            refresh_error = f"{e}, see the server log"
            print(f"Data refresh FAILED, still serving the previous data: {e}")

        # Go by the wall clock, in short sleeps: one long sleep would not
        # count the time the machine spends suspended.
        next_refresh = time.time() + REFRESH_INTERVAL_SECONDS
        while (remaining := next_refresh - time.time()) > 0:
            await asyncio.sleep(min(remaining, 60))


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage application lifecycle."""
    global db_conn
    db_conn = load_database_to_memory()

    refresh_task = asyncio.create_task(refresh_data_periodically())

    yield

    # Cleanup
    refresh_task.cancel()
    with suppress(asyncio.CancelledError):
        await refresh_task
    db_conn.close()


app = FastAPI(title="Tire Data API", lifespan=lifespan)


@app.get("/api/tires")
def search_tires(
    width: Optional[int] = Query(None, description="Tire width in mm"),
    profile: Optional[int] = Query(None, description="Tire profile/aspect ratio"),
    diameter: Optional[int] = Query(None, description="Wheel diameter in inches"),
    search: Optional[str] = Query(None, description="Search in tire name"),
    hide_all_season: bool = Query(True, description="Hide all-season tires"),
):
    """Search for tires based on query parameters."""

    # Build query
    query = "SELECT width, profile, diameter, full_name FROM tires WHERE 1=1"
    params = []

    if width is not None:
        query += " AND width = ?"
        params.append(width)

    if profile is not None:
        query += " AND profile = ?"
        params.append(profile)

    if diameter is not None:
        query += " AND diameter = ?"
        params.append(diameter)

    if search:
        query += " AND full_name LIKE ?"
        params.append(f"%{search}%")

    if hide_all_season:
        query += (
            " AND full_name NOT LIKE '%allseas%' AND full_name NOT LIKE '%all season%'"
        )

    query += " ORDER BY width, profile, diameter, full_name"

    # Execute query
    cursor = db_conn.execute(query, params)
    rows = cursor.fetchall()

    # Convert to list of dicts
    results = [
        {
            "width": row["width"],
            "profile": row["profile"],
            "diameter": row["diameter"],
            "full_name": row["full_name"],
        }
        for row in rows
    ]

    return results


@app.get("/api/status")
def data_status():
    """How fresh the served data is, and whether the latest refresh failed."""
    return {
        # Unix time of the last successful refresh, None if there never was one
        "data_updated_at": os.path.getmtime(DB_PATH)
        if os.path.exists(DB_PATH)
        else None,
        "refresh_error": refresh_error,
    }


@app.get("/")
def read_root():
    """Serve the main HTML page."""
    return FileResponse("tire_data.html")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=7123)
