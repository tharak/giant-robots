#!/usr/bin/env bash
# Builds the WebAssembly bundle into dist/ (what GitHub Pages serves).
set -euo pipefail
cd "$(dirname "$0")/.."
# The commit shown in the game: CI sets GITHUB_SHA, locally it is HEAD.
BUILD_COMMIT="${GITHUB_SHA:-$(git rev-parse HEAD 2>/dev/null || echo dev)}"
export BUILD_COMMIT="${BUILD_COMMIT:0:7}"
cargo build --locked --release --target wasm32-unknown-unknown --bin giant-robots
WASM_BINDGEN_VERSION=$(python3 - <<'PY'
import tomllib
with open('Cargo.lock', 'rb') as lock:
    packages = tomllib.load(lock)['package']
print(next(p['version'] for p in packages if p['name'] == 'wasm-bindgen'))
PY
)
if ! command -v wasm-bindgen >/dev/null || [[ "$(wasm-bindgen --version)" != "wasm-bindgen $WASM_BINDGEN_VERSION" ]]; then
  cargo install wasm-bindgen-cli --version "$WASM_BINDGEN_VERSION" --locked
fi
rm -rf dist
mkdir -p dist/pkg
wasm-bindgen --target web --no-typescript --remove-name-section --remove-producers-section \
  --out-dir dist/pkg --out-name giant_robots target/wasm32-unknown-unknown/release/giant-robots.wasm
cp web/index.html dist/index.html
mkdir -p dist/assets && cp -r assets/. dist/assets/
touch dist/.nojekyll
du -sh dist/pkg/*.wasm
