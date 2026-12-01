#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
core="$(cd "${1:?pass an isolated Core checkout}" && pwd)"
upstream="$core/crates/octos-web/src/state/__tests__"
local_fixtures=apps/web/src/test-fixtures/oup
git -C "$core" log -1 --format='Core %H'
# Compare the entire fixture directory so a new upstream scenario cannot vanish.
diff -ru "$upstream/fixtures" "$local_fixtures/fixtures"
diff -u "$upstream/lib/fixture-types.ts" "$local_fixtures/lib/fixture-types.ts"

# Compile the wire check against the caller's locked workspace and codecs.
# Cargo auto-discovers examples. An exclusive directory keeps an existing
# example intact and lets us remove only the files we created.
examples="$core/crates/octos-core/examples"
mkdir -p "$examples"
probe="$examples/web_oup_fixture_contract"
mkdir "$probe"
capture="$(mktemp)"
trap 'rm -f "$capture" "$probe/main.rs"; rmdir "$probe"' EXIT
cp scripts/oup-wire-roundtrip.rs "$probe/main.rs"
node --experimental-strip-types scripts/oup-fixture-frames.mjs |
  cargo run --quiet --locked --manifest-path "$core/Cargo.toml" -p octos-core --example web_oup_fixture_contract > "$capture"
OUP_CORE_REPLAY="$capture" pnpm --filter @octos-org/octoscode-web exec vitest run src/features/timeline/oup-fixtures.test.ts
