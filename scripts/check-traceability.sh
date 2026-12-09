#!/usr/bin/env bash
# AC-S13-03: every acceptance criterion in docs/specs has a test that cites it.
# While specs are in progress, untested ACs are reported (warning). Set
# TRACEABILITY_STRICT=1 (CI on main, release) to turn the report into a failure.
set -euo pipefail
cd "$(dirname "$0")/.."

acs="$(grep -rhoE '\*\*AC-S[0-9]{2}-[0-9]{2}\*\*' docs/specs | tr -d '*' | sort -u)"
cited="$(grep -rhoE 'AC-S[0-9]{2}-[0-9]{2}' tests frontend cms/web/modules/custom scripts \
  --include='*.ts' --include='*.tsx' --include='*.mjs' --include='*.php' --include='*.sh' 2>/dev/null \
  | grep -v '^$' | sort -u || true)"

missing="$(comm -23 <(echo "$acs") <(echo "$cited"))"
total=$(echo "$acs" | grep -c . || true)
untested=$(echo "$missing" | grep -c . || true)

echo "Acceptance criteria: $total, with a citing test: $((total - untested)), untested: $untested"
if [[ $untested -gt 0 ]]; then
  echo "$missing" | sed 's/^/  untested: /' | head -200
  if [[ "${TRACEABILITY_STRICT:-0}" == "1" ]]; then echo "Traceability check FAILED"; exit 1; fi
fi
