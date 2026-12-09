#!/usr/bin/env bash
# AC-S11-06 (dashboards): lint the provisioned Grafana dashboards.
#   - every file is valid JSON with a non-empty uid and title
#   - uids are unique across files
#   - panel ids are unique within a dashboard
#   - every panel (rows and nested panels included) names a datasource, and every
#     datasource reference is the provisioned Prometheus uid (`prometheus`)
set -euo pipefail
cd "$(dirname "$0")/.."

dir=monitoring/grafana/dashboards
fail=0
err() { echo "  $1"; fail=1; }

shopt -s nullglob
files=("$dir"/*.json)
[[ ${#files[@]} -gt 0 ]] || { echo "No dashboards in $dir"; exit 1; }

uids=""
for f in "${files[@]}"; do
  if ! jq empty "$f" 2>/dev/null; then err "$f: invalid JSON"; continue; fi
  uid="$(jq -r '.uid // empty' "$f")"
  [[ -n "$uid" ]] || err "$f: missing uid"
  [[ -n "$(jq -r '.title // empty' "$f")" ]] || err "$f: missing title"
  uids+="$uid"$'\n'

  # All panels, flattening collapsed rows.
  panels='[.panels[]?, (.panels[]?.panels[]?)]'
  while IFS= read -r p; do [[ -n "$p" ]] && err "$f: panel without datasource: $p"; done \
    < <(jq -r "$panels | .[] | select(.datasource == null) | \"\(.id) \(.title)\"" "$f")
  while IFS= read -r p; do [[ -n "$p" ]] && err "$f: datasource is not uid 'prometheus': $p"; done \
    < <(jq -r "$panels | .[] | select(.datasource != null and .datasource.uid != \"prometheus\") | \"\(.id) \(.title) -> \(.datasource)\"" "$f")
  while IFS= read -r p; do [[ -n "$p" ]] && err "$f: query datasource is not uid 'prometheus': $p"; done \
    < <(jq -r "$panels | .[] | .targets[]? | select(.datasource.uid != \"prometheus\") | .expr" "$f")
  dup_ids="$(jq -r "$panels | map(.id) | group_by(.) | map(select(length > 1) | .[0]) | .[]" "$f")"
  [[ -z "$dup_ids" ]] || err "$f: duplicate panel ids: $(echo $dup_ids)"
done

dups="$(printf '%s' "$uids" | sort | uniq -d)"
[[ -z "$dups" ]] || err "duplicate dashboard uids: $(echo $dups)"

if [[ $fail -ne 0 ]]; then echo "Dashboard lint FAILED"; exit 1; fi
echo "Dashboard lint OK (${#files[@]} dashboards)"
