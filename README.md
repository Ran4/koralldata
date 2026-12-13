Queries Koralldata because the web interface is terrible.

# Running

`make run`

The server fetches fresh data (summer and winter tires) from Koralldata when it
starts, and then every fourth day for as long as it keeps running. Until a
refresh is done, and if one fails, it keeps serving the data it already has;
the page shows how old that data is.


# When the refresh stops working

The fetch replays a request captured from a live Koralldata session
(`requestbody.json`), and that session does not live forever. When it has
expired: open the shop in Firefox, click "Visa artiklarna" with devtools open,
and paste the body of the POST to `WebServiceDispatcher.wso/CallAction/JSON`
into `requestbody.json`. If that is not enough, also update the `dfWebApp`
cookie in `get_tire_data_json_from_koralldata/__main__.py`.

To fetch another tire type, add its code from the "Ange typ" dropdown to
`TIRE_TYPES` in `get_tire_data_json_from_koralldata/query_templating.py`.
