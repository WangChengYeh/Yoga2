"""Evaluate the real seven-channel poses with the existing projection tests."""

import sys, json
from weld_seam import Glb
from luna_chin_2230 import lip_cover
import teeth_rays

g = Glb(sys.argv[1])
rows = json.load(open(sys.argv[2]))["rows"]
states = [tuple(w) for w in rows.values()]
lip_cover.STATES = teeth_rays.STATES = states
teeth_rays.IDLE = states[0]
counts = lip_cover.check_covers(g)
print(dict(zip(rows, counts.values())))
if teeth_rays.check(g) or any(counts.values()):
    raise SystemExit(1)
