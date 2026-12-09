#!/usr/bin/env bash
# AC-S01-06: every image reference uses an exact version tag.
# Rejects `latest`, missing tags, and major/minor-only tags such as node:24 or mariadb:11.4.
set -euo pipefail
cd "$(dirname "$0")/.."

fail=0
check() {
  local file="$1" ref="$2"
  # Variable-driven refs (our own built images) are pinned by IMAGE_TAG.
  [[ "$ref" == *'${'* ]] && return 0
  [[ "$ref" == scratch ]] && return 0
  local tag="${ref##*:}"
  if [[ "$ref" != *:* || "$tag" == "latest" ]]; then
    echo "UNPINNED  $file: $ref (no tag or latest)"; fail=1; return
  fi
  # Require at least MAJOR.MINOR.PATCH (optionally prefixed with v, optionally suffixed).
  if ! [[ "$tag" =~ ^v?[0-9]+\.[0-9]+\.[0-9]+ ]]; then
    echo "UNPINNED  $file: $ref (tag is not an exact version)"; fail=1
  fi
}

while IFS= read -r line; do
  file="${line%%:*}"; ref="$(echo "${line#*:}" | awk '{print $2}')"
  check "$file" "$ref"
done < <(grep -rEn --include=docker-compose*.yml '^\s+image:' . | sed -E 's/^([^:]+):[0-9]+:/\1:/')

while IFS= read -r line; do
  file="${line%%:*}"; ref="$(echo "${line#*:}" | awk '{print $2}')"
  [[ "$ref" =~ ^[a-z0-9_-]+$ ]] && continue   # reference to an earlier build stage
  check "$file" "$ref"
done < <(find . -name Dockerfile -not -path '*/node_modules/*' -exec grep -HE '^FROM ' {} \;)

if [[ $fail -ne 0 ]]; then echo "Pinned-image check FAILED"; exit 1; fi
echo "Pinned-image check OK"
