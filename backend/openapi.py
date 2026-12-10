"""Writes the app's OpenAPI document for the frontend's generated types."""

import json
from pathlib import Path

OUTPUT = (
    Path(__file__).resolve().parent.parent / "frontend" / "src" / "api" / "openapi.json"
)


def document() -> str:
    from backend.main import create_app

    app = create_app("sqlite://", seed_on_start=False, test_mode=False, local_mode=True)
    return json.dumps(app.openapi(), indent=2, sort_keys=True) + "\n"


if __name__ == "__main__":
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(document())
    print(f"Wrote {OUTPUT}")
