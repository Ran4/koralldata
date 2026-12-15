.PHONY: run test raw_tire_data.json tire_data.db

PORT = 7123

# The server keeps running in the background after this, and reloads itself and
# the page when the code changes. Running it again replaces it: whatever still
# listens on the port is stopped first.
run:
	@fuser -s -k -TERM $(PORT)/tcp; for i in $$(seq 50); do fuser -s $(PORT)/tcp || break; sleep 0.1; done
	uv run python serve.py &
	@for i in $$(seq 50); do curl -s -m 1 http://localhost:$(PORT)/ >/dev/null && break; sleep 0.2; done
	firefox http://localhost:$(PORT)

# Tests of the page (needs Bun), and of the Python side
test:
	bun test tests
	uv run python -m unittest --buffer tests/test_server.py

# The server refreshes the data by itself (at startup, then every fourth day),
# so the two targets below are only needed for doing a step by hand.

# Fetch fresh dumps (summer + winter) from Koralldata into data/. Always re-runs.
raw_tire_data.json:
	uv run python -m get_tire_data_json_from_koralldata

# Build the SQLite DB from the dumps already in data/ (does NOT re-fetch).
# For a full refresh run: make raw_tire_data.json && make tire_data.db
tire_data.db:
	uv run python create_db_from_tire_data_json.py
