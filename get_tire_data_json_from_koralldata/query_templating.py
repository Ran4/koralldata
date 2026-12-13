import json
import os

# Captured request body from a live Koralldata session (Firefox devtools ->
# the POST to WebServiceDispatcher.wso/CallAction/JSON when clicking "Visa
# artiklarna"). To refresh after the session expires, just paste a new capture
# into requestbody.json — no code changes needed.
REQUEST_BODY_PATH = os.path.join(
    os.path.dirname(os.path.dirname(__file__)), "requestbody.json"
)

# The values of Koralldata's "Ange typ" dropdown that we fetch. A single capture
# is used for all of them, whichever type it was made with: the dropdown value
# is swapped before the request is sent.
TIRE_TYPES = {
    "PVS": "summer",
    "PVF": "winter (friction)",
}


def get_query_template():
    with open(REQUEST_BODY_PATH) as f:
        return json.load(f)


def get_query_for_tire_type(slag: str):
    """The captured request, with the "Ange typ" dropdown set to `slag`."""
    template = get_query_template()

    for synced_object in template["ActionRequest"]["Header"]["aSyncProps"]:
        if synced_object["sO"].endswith(".oWebSlag"):
            props = {prop["sN"]: prop for prop in synced_object["aP"]}
            props["psValue"]["sV"] = slag
            props["pbChanged"]["sV"] = "1"
            return template

    raise ValueError(f"No 'Ange typ' dropdown (oWebSlag) found in {REQUEST_BODY_PATH}")
