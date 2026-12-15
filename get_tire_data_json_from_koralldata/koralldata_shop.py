"""Fetches tire lists from Koralldata's web shop, the way its own web page does.

The shop is a DataFlex WebApp. Its browser client holds all the state and
sends it along with every call: the session cookie, the properties the server
has "synchronized" for each control on the page, and the state of the data
dictionaries behind them. So loading the app is all it takes to get a session
of our own, and from there choosing a tire type and clicking "Visa artiklarna"
is one more call.
"""

import requests

BASE_URL = "http://shop.koralldata.se/"

# Whose shop to load: the page is opened as index.html?ID=<shop>, and the
# server picks the shop from the Referer of the calls that follow.
SHOP_ID = "SKANSTULL"

# The two controls we use, by their full names in the web app
TIRE_TYPE_DROPDOWN = "oDeckButik.oWebMainPanel.oWebCardContainer1.oWebCardArtikelval.oUrvalDeck.oWebPanelSoknamn.oWebSlag"
SHOW_TIRES_BUTTON = "oDeckButik.oWebMainPanel.oWebCardContainer1.oWebCardArtikelval.oUrvalDeck.oWebPanelSoknamn.oVisaArtiklarna_bn"

# What the browser client reports about itself (an ordinary desktop browser)
BROWSER_PROPERTIES = {
    "peMode": "10",
    "pbIsMobile": "0",
    "piScreenWidth": "1920",
    "piScreenHeight": "1080",
    "piWindowWidth": "1504",
    "piWindowHeight": "740",
}


def call_action(session, header, target, action, params):
    """Call one action on one object of the web app, and return the answer."""
    response = session.post(
        BASE_URL + "WebServiceDispatcher.wso/CallAction/JSON",
        headers={
            "User-Agent": "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0",
            "Accept": "*/*",
            "Referer": f"{BASE_URL}index.html?ID={SHOP_ID}",
            "Origin": BASE_URL.rstrip("/"),
        },
        json={
            "ActionRequest": {
                "Header": header,
                "aActions": [
                    {
                        "sTarget": target,
                        "sAction": action,
                        "aParams": params,
                        "tData": None,
                    }
                ],
            }
        },
        # This runs unattended, so never hang forever: (connect, read) seconds.
        timeout=(30, 600),
    )

    if response.status_code != 200:
        raise Exception((response.status_code, response.text))

    return response.json()


def fetch_tire_list(slag: str):
    """Return the shop's answer to "Visa artiklarna" for one tire type.

    `slag` is a value of the "Ange typ" dropdown, e.g. "PVS".
    """
    session = requests.Session()
    browser_properties = [
        {"sN": name, "sV": value} for name, value in BROWSER_PROPERTIES.items()
    ]

    # Loading the app starts a session (a cookie), and answers with the
    # initial state of the page.
    app = call_action(
        session,
        {
            "sFocus": "",
            "aDDODefs": [],
            "aSyncProps": [{"sO": "", "aP": browser_properties}],
            "aAdvSyncP": [],
        },
        target="",
        action="LoadWebApp",
        params=["1"],
    )["Header"]

    # The state of the page, as properties per object ("" is the app itself)
    synced_properties = {
        synced_object["sO"]: synced_object["aP"] for synced_object in app["aSyncProps"]
    }
    synced_properties[""] = browser_properties + synced_properties.get("", [])

    # Choose the tire type, as a change made by the user
    dropdown = {prop["sN"]: prop for prop in synced_properties[TIRE_TYPE_DROPDOWN]}
    dropdown["psValue"]["sV"] = slag
    dropdown["pbChanged"]["sV"] = "1"

    return call_action(
        session,
        {
            "sFocus": SHOW_TIRES_BUTTON,
            "aDDODefs": app["aDDODefs"],
            "aSyncProps": [
                {"sO": name, "aP": props} for name, props in synced_properties.items()
            ],
            "aAdvSyncP": app["aAdvSyncP"],
        },
        target=SHOW_TIRES_BUTTON,
        action="OnClick",
        params=[],
    )
