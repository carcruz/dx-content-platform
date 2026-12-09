#!/usr/bin/env bash
# AC-S01-05: no .env, keys or credentials are tracked by git.
set -euo pipefail
cd "$(dirname "$0")/.."
git rev-parse --git-dir >/dev/null 2>&1 || { echo "Not a git repo, skipping"; exit 0; }

bad="$(git ls-files --cached --others --exclude-standard | grep -E '(^|/)\.env($|\.)|\.(key|pem|p12|pfx)$|(^|/)id_(rsa|ed25519)' | grep -v '^\.env\.example$' || true)"
if [[ -n "$bad" ]]; then
  echo "Secret-like files would be committed:"; echo "$bad"; exit 1
fi
echo "No-secrets check OK"
