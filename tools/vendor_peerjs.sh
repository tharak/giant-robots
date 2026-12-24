#!/usr/bin/env bash
# Puts PeerJS, which introduces the browsers of a game with friends to each other (web/js/net/link.js), in web/js/vendor/peerjs.js,
# so the page needs no other site for it. Run it to change the version: tools/vendor_peerjs.sh
set -euo pipefail
PEERJS=1.5.5
here="$(cd "$(dirname "$0")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
cd "$work"
npm init -y >/dev/null
npm install --silent --no-audit --no-fund "peerjs@$PEERJS"
{
  echo "/* PeerJS $PEERJS, https://peerjs.com, MIT license: see peerjs.LICENSE. Made by tools/vendor_peerjs.sh */"
  grep -v '^//# sourceMappingURL' node_modules/peerjs/dist/peerjs.min.js
} > "$here/../web/js/vendor/peerjs.js"
cp node_modules/peerjs/LICENSE "$here/../web/js/vendor/peerjs.LICENSE"
