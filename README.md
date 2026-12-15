Queries Koralldata because the web interface is terrible.

# Running

`make run`

The server fetches fresh data (summer and winter tires) from Koralldata when it
starts, and then every fourth day for as long as it keeps running. Until a
refresh is done, and if one fails, it keeps serving the data it already has;
the page shows how old that data is.

Changes to the code are hot-reloaded: the server restarts when a `.py` file is
saved, and an open page reloads itself when either the server or `tire_data.html`
has changed. Such a restart does not fetch the data again.


# Two sizes ("2 däck")

Lists the tires that are made in both of two sizes, for cars with different tires
front and rear. Koralldata only gives a free-text name per tire, so the page works
out brand and model from it. The rules, and the spellings they cope with, are in
the `tire-matching` script in `tire_data.html`. `make test` tests them (needs
[Bun](https://bun.sh)).


# Saved cars ("Ladda bil")

"Spara däckuppsättning" saves the sizes searched for to a car: four of the same, or
staggered (two front, two rear). A car can have any number of setups, and "Ladda bil"
searches for one of them. They are kept by the server in `cars.json`, which is not in
git and cannot be fetched again, so that is the file to back up.


# How the data is fetched

Koralldata's shop is a DataFlex WebApp, and the fetch talks to it the way its
own web page does: it loads the app, which starts a new session, picks a tire
type in the "Ange typ" dropdown and clicks "Visa artiklarna"
(`get_tire_data_json_from_koralldata/koralldata_shop.py`). Nothing has to be
captured from a browser.

Which tire types to fetch is `TIRE_TYPES` in
`get_tire_data_json_from_koralldata/__main__.py`.
