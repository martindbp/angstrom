#!/bin/bash
# tools/car.sh out.png mode "fwd,right,height,lookfwd,lookright,lookheight,fov" ...   close views of the parked car, in its own coordinates
H=$(cd "$(dirname "$0")" && pwd); D=$(mktemp -d); out=$1; mode=$2; shift 2; n=0; h=''
for v in "$@"; do n=$((n+1)); q=$(python3 - "$v" <<'P'
import sys,math
f,r,y,lf,lr,ly,fov=map(float,sys.argv[1].split(','))
CX,CS=-2.42,33.5 # where it is parked, facing south; its right is west
X=lambda f,r:(CX-r,CS-f)
(a,b),(c,d)=X(f,r),X(lf,lr); dx,ds=c-a,d-b
print(','.join('%.4f'%t for t in (a,b,math.atan2(-dx,ds),math.atan2(ly-y,math.hypot(dx,ds)),y,fov)))
P
); "$H/shot.sh" "$D/$n.png" "index.html?view=$q&mode=$mode" 1344,756 & h="$h<img src=$n.png>"; done; wait
echo "<style>*{margin:0}body{display:grid;grid-template-columns:1fr 1fr;gap:4px;width:1900px;background:#000}img{width:948px;display:block}</style>$h" > "$D/s.html"
"${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" --headless=new --user-data-dir="$D/p" --window-size=1900,$(( (n+1)/2*538 )) --screenshot="$out" "file://$D/s.html" >/dev/null 2>&1; rm -rf "$D"
