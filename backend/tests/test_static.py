import pytest
from fastapi.testclient import TestClient

from backend.main import create_app

PAGE = "<!doctype html><title>Accountable</title>"


@pytest.fixture
def dist(tmp_path):
    folder = tmp_path / "dist"
    (folder / "assets").mkdir(parents=True)
    (folder / "index.html").write_text(PAGE)
    (folder / "assets" / "app.js").write_text("console.log('app')")
    (folder / "favicon.svg").write_text("<svg/>")
    return folder


@pytest.fixture
def built(db_url, dist):
    with TestClient(create_app(db_url, seed_on_start=False, frontend_dist=dist)) as c:
        yield c


@pytest.mark.parametrize("path", ["/", "/deals/3", "/organizations", "/no/such/page"])
def test_pages_get_the_frontend(built, path):
    response = built.get(path)
    assert response.status_code == 200
    assert response.text == PAGE
    assert response.headers["content-type"].startswith("text/html")


def test_files_are_served(built):
    assert built.get("/assets/app.js").text == "console.log('app')"
    assert built.get("/favicon.svg").text == "<svg/>"


@pytest.mark.parametrize("path", ["/", "/deals/3", "/favicon.svg"])
def test_the_page_and_root_files_are_checked_again_on_every_load(built, path):
    """A new build shows at once, rather than a cached old page."""
    assert built.get(path).headers["cache-control"] == "no-cache"


def test_hashed_assets_are_cached_for_good(built):
    response = built.get("/assets/app.js")
    assert response.headers["cache-control"] == "public, max-age=31536000, immutable"
    again = built.get(
        "/assets/app.js", headers={"If-None-Match": response.headers["etag"]}
    )
    assert again.status_code == 304


def test_a_missing_asset_is_a_404(built):
    assert built.get("/assets/missing.js").status_code == 404


def test_files_outside_the_folder_are_never_served(built, dist):
    (dist.parent / "secret.txt").write_text("secret")
    for path in ("/..%2Fsecret.txt", "/../secret.txt", "/%2E%2E/secret.txt"):
        assert built.get(path).text != "secret", path


@pytest.mark.parametrize("method", ["GET", "POST"])
@pytest.mark.parametrize("path", ["/api/nope", "/api"])
def test_unknown_api_paths_stay_json_404s(built, method, path):
    response = built.request(method, path)
    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found"}


def test_the_api_still_answers(built):
    assert built.get("/api/health").json() == {"status": "ok"}
    assert built.get("/api/organizations").status_code == 401


def test_without_a_build_only_the_api_is_served(db_url, tmp_path):
    app = create_app(db_url, seed_on_start=False, frontend_dist=tmp_path / "none")
    with TestClient(app) as client:
        assert client.get("/").status_code == 404
        assert client.get("/deals/3").status_code == 404
        assert client.get("/api/health").status_code == 200
