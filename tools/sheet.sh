#!/bin/bash
# tools/sheet.sh out.png "x,s,yaw,pitch[,mode]" ...   up to 4 views of the game on one small picture (server must run)
H=$(cd "$(dirname "$0")" && pwd); D=$(mktemp -d); out=$1; shift; n=0; h=''
for v in "$@"; do n=$((n+1)); m=$(echo "$v" | cut -d, -f5); "$H/shot.sh" "$D/$n.png" "index.html?view=$(echo "$v" | cut -d, -f1-4)&mode=${m:-full}" 1344,756 & h="$h<img src=$n.png>"; done; wait
echo "<style>*{margin:0}body{display:grid;grid-template-columns:1fr 1fr;gap:4px;width:1344px;background:#000}img{width:670px;display:block}</style>$h" > "$D/s.html"
"${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" --headless=new --user-data-dir="$D/p" --window-size=1344,$(( (n+1)/2*381 )) --screenshot="$out" "file://$D/s.html" >/dev/null 2>&1; rm -rf "$D"
