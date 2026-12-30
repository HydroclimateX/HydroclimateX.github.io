#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$ROOT_DIR/.env"
KEY="ANALYTICS_ADMIN_PASSWORD_HASH"

fail() { printf '[analytics-password] error: %s\n' "$*" >&2; exit 1; }

cd "$ROOT_DIR"
command -v docker >/dev/null 2>&1 || fail "docker is required"
command -v python3 >/dev/null 2>&1 || fail "python3 is required"
[[ -f "$ENV_FILE" ]] || fail "$ENV_FILE does not exist"
[[ -t 0 && -t 1 ]] || fail "run this command interactively from the ECS terminal"

# A hash exported by an older shell would override the corrected .env value.
unset ANALYTICS_ADMIN_PASSWORD_HASH

first=""
second=""
encoded=""
trap 'unset first second encoded' EXIT

read -r -s -p "New Analytics administrator password (at least 10 characters): " first
printf '\n'
[[ ${#first} -ge 10 ]] || fail "password must contain at least 10 characters"
read -r -s -p "Repeat password: " second
printf '\n'
[[ "$first" == "$second" ]] || fail "passwords do not match"

encoded="$(
  printf '%s' "$first" |
    docker compose run --rm --no-deps -T analytics-api \
      python -c 'import sys; from analytics_app.security import hash_password; print(hash_password(sys.stdin.read()))'
)"
encoded="${encoded%$'\r'}"
unset first second

expected_prefix='$argon2id$v=19$m=65536,t=3,p=4$'
[[ "$encoded" == "$expected_prefix"* ]] || fail "generated hash is not the expected complete Argon2id hash"

printf '%s' "$encoded" |
  python3 "$SCRIPT_DIR/set_env_secret.py" "$ENV_FILE" "$KEY"
unset encoded

docker compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 120 analytics-api
docker compose exec -T analytics-api python -c \
  'import os; from argon2 import extract_parameters; h=os.environ.get("ANALYTICS_ADMIN_PASSWORD_HASH", ""); p=extract_parameters(h); assert p.type.name == "ID"; print("Verified Argon2id administrator hash.")'
docker compose exec -T analytics-api python -c \
  'from analytics_app.config import Settings; from analytics_app.repository_postgres import PostgresRepository; PostgresRepository(Settings.from_env().database_url).revoke_all_sessions(); print("Revoked existing administrator sessions.")'

printf '[analytics-password] Password updated. Sign in at https://analytics.hydroclimatex.com/\n'
