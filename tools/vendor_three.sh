#!/usr/bin/env bash
# Makes web/js/vendor/three.js: the parts of three.js the game uses (tools/three-entry.js) in one small file, so the
# page needs no build and no other site. Run it to change the version or what is used: tools/vendor_three.sh
set -euo pipefail
THREE=0.188.0
ESBUILD=0.25.12
here="$(cd "$(dirname "$0")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
cd "$work"
npm init -y >/dev/null
npm install --silent --no-audit --no-fund "three@$THREE" "esbuild@$ESBUILD"
cp "$here/three-entry.js" entry.js
npx esbuild entry.js --bundle --minify --format=esm --target=es2022 --legal-comments=none \
  --banner:js="/* three.js $THREE, https://threejs.org, MIT license: see three.LICENSE. Made by tools/vendor_three.sh */" \
  --outfile="$here/../web/js/vendor/three.js"
cp node_modules/three/LICENSE "$here/../web/js/vendor/three.LICENSE"
