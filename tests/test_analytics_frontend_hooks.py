from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def test_public_pages_load_privacy_first_telemetry_bootstrap() -> None:
    homepage = read("index.html")
    showcase = read("showcase/wasp-web/index.html")
    lisflood = read("lisflood-app/index.html")
    lisflood_app = read("lisflood-app/app.js")
    dockerfile = read("nginx/Dockerfile")
    tracker = read("analytics.js")

    assert 'src="/analytics.js"' in homepage
    assert 'src="/analytics.js"' in showcase
    assert 'src="/analytics.js"' in lisflood
    assert "https://telemetry.hydroclimatex.com/config.json" in tracker
    assert "lisflood.hydroclimatex.com" in tracker
    assert "data-domains" in tracker
    for event in ("wasp_launch", "lisflood_launch", "publication_click", "github_click", "file_download"):
        assert event in tracker
    assert "lisflood_run" in lisflood_app
    assert "COPY analytics.js /usr/share/nginx/lisflood/analytics.js" in dockerfile
    assert "email" not in tracker.lower()


def test_pages_workflow_publishes_analytics_bootstrap() -> None:
    workflow = read(".github/workflows/static.yml")

    assert "analytics.js" in workflow


def test_wasp_frontend_starts_session_and_tracks_software_downloads() -> None:
    app = read("wasp-app/index.html")

    assert "'/api/usage/session'" in app
    assert "'/api/usage/software-download'" in app
    assert "trackSoftwareDownload" in app
    assert "/downloads/WASP.zip" in app
    assert "/downloads/WASP_python.zip" in app
    assert "/downloads/WASP_matlab.zip" in app
    assert "logos/r.svg" in app and "logos/python.svg" in app and "logos/matlab.png" in app
    assert "keepalive: true" in app
    assert "lastResult.analytics_run_id" not in app


def test_analytics_login_failure_shows_a_clear_message() -> None:
    app = read("analytics_app/static/app.js")

    assert "path !== '/auth/login'" in app
    assert "if (message === 'invalid credentials') message = 'Invalid email or password'" in app
