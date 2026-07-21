#!/usr/bin/env bash
set -euo pipefail
ENV_FILE="${1:-/Users/smzdm/Documents/Codex/2026-07-21/zai/.secrets/wahaha-socks/github-actions-secrets.env}"
if [[ ! -f "$ENV_FILE" ]]; then
  echo "secrets env not found: $ENV_FILE" >&2
  exit 1
fi
if ! command -v gh >/dev/null 2>&1; then
  echo "GitHub CLI (gh) 未安装。请先执行: brew install gh && gh auth login" >&2
  exit 1
fi
if ! gh auth status >/dev/null 2>&1; then
  echo "请先登录 GitHub CLI: gh auth login" >&2
  exit 1
fi
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
for key in ANDROID_KEYSTORE_BASE64 ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_ALIAS ANDROID_KEY_PASSWORD; do
  if [[ -z "${!key:-}" ]]; then
    echo "missing $key in $ENV_FILE" >&2
    exit 1
  fi
  printf '%s' "${!key}" | gh secret set "$key" --repo boomoodxf/wahaha-socks
  echo "set $key"
done
echo "All GitHub Actions signing secrets configured."
