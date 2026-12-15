Queries Koralldata because the web interface is terrible.

# Running

`make run`

The server fetches fresh data (summer and winter tires) from Koralldata when it
starts, and then every fourth day for as long as it keeps running. Until a
refresh is done, and if one fails, it keeps serving the data it already has;
the page shows how old that data is.


# How the data is fetched

Koralldata's shop is a DataFlex WebApp, and the fetch talks to it the way its
own web page does: it loads the app, which starts a new session, picks a tire
type in the "Ange typ" dropdown and clicks "Visa artiklarna"
(`get_tire_data_json_from_koralldata/koralldata_shop.py`). Nothing has to be
captured from a browser.

Which tire types to fetch is `TIRE_TYPES` in
`get_tire_data_json_from_koralldata/__main__.py`.
