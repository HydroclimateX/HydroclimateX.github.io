# ADR-003 — GitHub Pages deployment and Scholar sync

Accepted 2026-08-01, revised 2026-12-30.

## Publishing

Pages uses GitHub Actions. Pushes to main and manual dispatches on main
deploy without contacting Scholar unless a manual run selects
`refresh_scholar`. The scheduled run attempts a refresh on the first of
each month at 01:00 UTC (09:00 Beijing, subject to runner delays). The Pages
concurrency group serializes releases. Each job checks out current main.

Only the static homepage, scripts, styles, showcase, data, figures and optional
assets enter the Pages artifact. The build injects a UTC+8 timestamp into the
staged footer. ECS applications, Git history, infrastructure and the Actions
check report stay outside the artifact.

## Monthly record

The standard-library sync script fetches the public profile 4iVouPYAAAAJ.
CI starts with a temporary copy of the curated list. At least half the curated
titles must match valid primary rows. This checks profile overlap, not full
coverage. The log gives the match count. Unmatched records retain their prior
citation counts. The sync also adds new records. Conflicting curated
keys stop the refresh. Known secondary listings cannot overwrite primary
counts. The list can include manually verified works absent from Scholar.

Each attempted scheduled or opted-in manual refresh commits its latest check
to `.github/scholar-sync.json` with its UTC time, outcome, snapshot date and
Actions run ID. Only successful refreshes also copy both snapshot files into
`data/`. On failure, inspect the warning and run log. The last successful
Scholar timestamp stays unchanged. The website displays that time in UTC+8
and preserves date-only precision for legacy files. Publication filtering
uses the curated fallback if the JSON request fails.

The check commit is real repository activity even when Scholar returns 403.
The default Actions token prevents a recursive push deployment. This depends
on the runner starting and permission to push to main. A disabled schedule
cannot restart itself. Check the [workflow](https://github.com/HydroclimateX/HydroclimateX.github.io/actions/workflows/static.yml)
if checks stop, enable it if disabled for inactivity, then dispatch on main.
See [GitHub's inactivity rule](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows).

For a local refresh, run `python3 scripts/sync_scholar.py` to preview.
Run with `--write` in a clean checkout, inspect both JSON diffs, run
`python3 -m unittest tests.test_sync_scholar tests.test_https_pages_deployment tests.test_homepage_styles`
and commit the two files together. No credentials are required to fetch the
public profile.
