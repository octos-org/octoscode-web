#!/bin/sh
# Generate the access token once and keep it in the data volume, so it
# survives restarts and image upgrades.
set -eu
token_file=/data/auth-token
if [ ! -s "$token_file" ]; then
  umask 077
  head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n' >"$token_file"
fi
OCTOS_AUTH_TOKEN=$(cat "$token_file")
export OCTOS_AUTH_TOKEN
set -- --host 0.0.0.0 --port 50080 --data-dir /data "$@"
# Optional: the model to use, from .env (OCTOS_PROVIDER, OCTOS_MODEL and the
# provider's API key variable, e.g. DEEPSEEK_API_KEY).
if [ -n "${OCTOS_PROVIDER:-}" ]; then
  set -- "$@" --provider "$OCTOS_PROVIDER"
fi
if [ -n "${OCTOS_MODEL:-}" ]; then
  set -- "$@" --model "$OCTOS_MODEL"
fi
exec octos serve "$@"
