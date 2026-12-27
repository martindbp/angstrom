#!/bin/bash
# tools/shot.sh out.png "path?query" [WxH]   screenshot of a page on the running World Desk server
D=$(mktemp -d); rm -f "$1"
"${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" --headless=new --user-data-dir="$D" --no-first-run --use-angle=metal --enable-gpu --ignore-gpu-blocklist --enable-logging=stderr --window-size=${3:-1344,843} --timeout=11000 --screenshot="$1" "http://localhost:${PORT:-8090}/tools/frame.html#$2" 2>"$D/log" >/dev/null & C=$!
for i in $(seq 60); do [ -s "$1" ] && break; sleep .5; done; sleep .5; kill $C 2>/dev/null; wait $C 2>/dev/null
grep -E "CONSOLE.*(rror|arn)|Uncaught" "$D/log" | cut -c1-250; [ -s "$1" ] || echo "no picture: $2"; rm -rf "$D"
