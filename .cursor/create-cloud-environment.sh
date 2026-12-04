#!/usr/bin/env bash
# Create a Cloud Agent environment for 0xenzyme/lantai.
# Requires: CURSOR_API_KEY from https://cursor.com/dashboard/integrations
# Push .cursor/environment.json to GitHub before using --repo-file (default).

set -euo pipefail

OWNER="${OWNER:-personal}"
NAME="${NAME:-lantai}"
REPO_URL="https://github.com/0xenzyme/lantai"
MODE="${1:---repo-file}"

if [[ -z "${CURSOR_API_KEY:-}" ]]; then
  echo "Set CURSOR_API_KEY (Cursor Dashboard → Integrations)." >&2
  exit 1
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_JSON="$(cat "$ROOT/.cursor/environment.json" | python3 -c 'import json,sys; print(json.dumps(json.load(sys.stdin)))')"

if [[ "$MODE" == "--repo-file" ]]; then
  BODY=$(python3 - <<PY
import json
print(json.dumps({
  "owner": "$OWNER",
  "name": "$NAME",
  "repos": [{"url": "$REPO_URL"}],
  "repoFile": {"url": "$REPO_URL", "path": ".cursor/environment.json"},
}))
PY
)
else
  BODY=$(python3 - <<PY
import json
env = json.loads('''$ENV_JSON''')
print(json.dumps({
  "owner": "$OWNER",
  "name": "$NAME",
  "repos": [{"url": "$REPO_URL"}],
  "environmentJson": json.dumps(env),
}))
PY
)
fi

curl --fail-with-body --request POST \
  --url https://api.cursor.com/v1/environments \
  -u "$CURSOR_API_KEY:" \
  --header 'Content-Type: application/json' \
  --data "$BODY"

echo