from backend.openapi import OUTPUT, document


def test_committed_openapi_matches_the_app():
    assert OUTPUT.exists(), (
        "Run `npm run api:types` to write frontend/src/api/openapi.json"
    )
    assert OUTPUT.read_text() == document(), (
        "frontend/src/api/openapi.json is out of date. Run `npm run api:types`."
    )
