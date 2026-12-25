"""Round the crown into the upswept nape and raise the gathered knot, in mm."""
import numpy as np
from scipy.interpolate import PchipInterpolator
from weld_seam import read, write_dense


def ramp(a, b, x):
    q = np.clip((x-a)/(b-a), 0, 1)
    return q*q*(3-2*q)


def profile(y, knots):
    ys, values = np.array(knots).T
    return PchipInterpolator(ys, values)(y.clip(ys[0], ys[-1]))


def temples(points):
    # Support the upper curve of each ear while leaving the lobes in place.
    # Sweep the outer layer smoothly into the front locks as it turns upward.
    x, y, z = points.T
    u = np.abs(x-2)
    side = ramp(52, 76, u)*ramp(-80, -44, z)*ramp(36, 2, z)
    lock = ramp(62, 89, u)*ramp(-73, -20, z)*ramp(48, -12, z)
    sweep = ramp(1498, 1538, y)*ramp(1595, 1539, y)
    dz = 23.8*sweep*lock
    arc = profile(y, [(1480, 0), (1487, .28), (1494, .8),
                      (1500, .95), (1507, .19), (1513, -.82), (1518, -1.67),
                      (1524, -2.13), (1529, -1.97), (1535, -1.63), (1538, -1.49),
                      (1543, -.86), (1550, .43), (1556, 1.44), (1564, 2.17),
                      (1572, 2.2), (1580, 1.9), (1592, 1.45), (1609, 0)])
    dx = np.sign(x-2)*side*arc
    return points + np.column_stack([dx, np.zeros_like(x), dz])


def soften_temple(points):
    """Round the two layers of hair crossing the ear in projection."""
    x, y, z = points.T
    u = np.abs(x-2)
    outer = ramp(53, 78, u)*ramp(-74, -48, z)*ramp(45, 28, z)
    # The two temple folds overlap when seen from the front. Tuck the
    # forward edge behind the outline of the mass of hair on each side.
    tip = profile(y, [(1482, 0), (1499, 1), (1507, 1), (1517, .56), (1525, 0)])
    tuck = ramp(-9, 13, z)*tip*np.where(x < 2, 1.47, 3.62)
    # Shape the outer curve independently of that fine forward hairline.
    left = profile(y, [(1482, 0), (1490, -.17), (1496, -.08), (1500, .05),
                       (1503, -.22), (1506, -.44), (1511, .51), (1516, .44),
                       (1522, .02), (1528, -.94), (1534, -1.39), (1539, -1.36),
                       (1546, -1.21), (1557, -.64), (1568, .05), (1590, 0)])
    right = profile(y, [(1482, 0), (1490, -.16), (1496, -.06), (1504, .38),
                        (1509, 1.0), (1515, -.14), (1520, -.57), (1528, -1.13),
                        (1534, -1.43), (1539, -1.39), (1546, -1.09),
                        (1557, -.38), (1568, .17), (1590, 0)])
    dx = np.sign(x-2)*outer*(np.where(x < 2, left, right)-tuck)
    crown = ramp(1508, 1536, y)*ramp(1589, 1538, y)
    dz = 19.75*crown*ramp(62, 89, u)*ramp(-57, -3, z)*ramp(58, 9, z)
    return points + np.column_stack((dx, np.zeros_like(x), dz))


def head(points, strands=False):
    x, y, z = points.T
    # Narrow the high temples. The backmask protects both ear anchors.
    crown = ramp(1522, 1575, y)
    arc = ramp(1555, 1640, y)
    backmask = 1-ramp(1525, 1511, y)*ramp(-63, -44, z)
    rear = ramp(-32, -85, z) * ramp(1410, 1440, y) * backmask
    temple = ramp(1511, 1548, y) * ramp(1590, 1548, y)
    dx = -(x-2) * (.009*crown + .165*rear + .051*temple*ramp(54, -9, z))
    lower = ramp(1490, 1540, y) * ramp(1590, 1540, y)
    behind = -(x-2) * (.018*crown + .165*rear + .035*lower)
    dx += (behind-dx)*ramp(-44, -78, z)
    # Round the forehead into the crown and keep the natural high point.
    drop = profile(z, [(-138, 0), (-90, 3), (-70, 4), (-40, .8), (-16, .5),
                       (2, .7), (22, 4.3), (45, 11), (65, 15), (88, 12)])
    dy = -arc*drop
    dy += 4.5*rear*ramp(1415, 1438, y)*ramp(1510, 1460, y)
    # Follow the sweep from the lower nape around the back of the skull.
    pull = profile(y, [(1409, 0), (1418, -8), (1429, -17), (1437, -15), (1450, -9),
                       (1468, -9), (1489, -9), (1505, -9), (1521, -6), (1537, 2),
                       (1546, 5), (1562, 3), (1590, 2), (1625, 1), (1647, 0)])
    dz = pull * ramp(-40, -96, z) * backmask
    # Limit the upper sweep to the exposed sheet above the scalp folds.
    dz *= 1-ramp(1460, 1500, y)*ramp(-137, -108, z)
    # Retain the brows and temples. The upper hair circles back from the forehead.
    lift = profile(y, [(1511, 0), (1529, 6), (1542, 8.3), (1552, 5),
                       (1567, 1), (1580, -4), (1598, -8), (1610, -10),
                       (1622, -4), (1638, 1)])
    # Give the strands clearance without a bulge in the exposed forehead.
    if not strands:
        lift *= .08 + .92*ramp(1548, 1575, y)
    dz += ramp(13, 57, z)*lift
    dx += (x-2)*ramp(20, 53, z)*ramp(1511, 1540, y)*ramp(1620, 1572, y)*.05
    dz -= 2*ramp(1615, 1634, y)*ramp(-20, 25, z)
    # Keep the brow and temple ridges at the original elevation. The
    # silhouette widens around the brow before tapering at the crown.
    if not strands:
        blend = ramp(1541, 1572, y)
        side = ramp(-29, -66, z)
        w = blend + (1-blend)*side
        dx, dy, dz = dx*w, dy*w, dz*w
    out = points + np.column_stack((dx, dy, dz))
    if not strands:
        # Smooth the sweep over the ear: diminish the bulge and fill the
        # depression above it, preserving the ridge above the eyebrow.
        tx, ty, tz = out.T
        side = ramp(40, 74, abs(tx-2)) * ramp(32, 4, tz) * ramp(-82, -51, tz)
        left = profile(ty, [(1506, 0), (1514, .5), (1520, -.25), (1529, -1.35),
                            (1535, -1.45), (1541, -1.3), (1547, -.35), (1553, 1.55),
                            (1560, 3.8), (1566, 4.35), (1571, 3.6), (1578, 1.75),
                            (1586, .95), (1596, .05), (1606, -.35), (1617, -1.35),
                            (1625, -.35), (1634, 0)])
        right = profile(ty, [(1506, 0), (1514, .45), (1521, -.6), (1529, -1.8),
                             (1535, -1.9), (1541, -1.9), (1547, -1.45), (1553, -.45),
                             (1560, 1.15), (1566, 1.5), (1571, .95), (1578, -.3),
                             (1586, -.3), (1596, .1), (1606, -.85), (1617, -2.5),
                             (1625, -1.3), (1634, 0)])
        out[:, 0] += np.where(tx < 2, -left, right) * side
    # Sweep the two upper sides into the crown, clear of the ears and forehead.
    tx, ty, tz = out.T
    cap = ramp(1532, 1571, ty) * ramp(1638, 1615, ty) * ramp(36, 68, abs(tx-2))
    out[:, 0] -= np.sign(tx-2) * cap * 3.65
    return soften_temple(temples(out))


def knot(points):
    # Wrap the outside coils toward the scalp. Broadening just the upper
    # portion keeps the attachment buried instead of widening the whole bun.
    x, y, z = (points - [2, 1595, -126.5]).T
    z += 13*(x/50)**2 + 15*ramp(2, 38, abs(x))
    z -= .035*y
    z -= 5*ramp(0, 25, y)*ramp(-3, -28, z)*ramp(29, 6, abs(x))
    cap = ramp(1, 36, y)
    lift = cap*(.5 - .085*x + 5.3*ramp(6, 37, abs(x)))
    z -= 7*cap + 1.6*ramp(-29, -5, y)*ramp(39, 23, y)
    arc = x*(1+.18*cap)+3
    # Rebalance the top coil towards the parting so the gathered bun has
    # one rounded outline above the scalp in front and three-quarter views.
    trim = profile(arc, [(-52, -.8), (-38, .2), (-31, 1.65), (-22, 3.6),
                         (-14, 3.55), (-9, 2.55), (-4, 1.7), (4, .95),
                         (10, .41), (20, .01), (30, -.4), (42, -2.3), (55, -4.4)])
    lift += cap*trim
    arc -= ramp(-9, 36, y)*3.2
    return np.column_stack((arc, y*1.075 + lift - 5.5*ramp(-14, -42, y), z*1.08)) + [0, 1595, -124]


def crown(g):
    parts = g.j['meshes'][0]['primitives']
    # Reduced nape grid from luna_willow/reduce_hair.py followed by the
    # spiral, with its two poles and 39 rings of 97 samples.
    split = 71*85 - 16*83
    if len(read(g, parts[18]['attributes']['POSITION'])) != split + 2 + 39*97:
        raise ValueError('Expected the #2222 updo topology')
    # Keep the overall standing height of the original coach. The new
    # high point is the top of the bun rather than the top of the scalp.
    height = read(g, parts[1]['attributes']['POSITION'])[:, 1].astype(float).max()*1000
    for i in (1, 10, 17, 18):
        a = parts[i]['attributes']
        p = read(g, a['POSITION']).astype(float)*1000
        n = read(g, a['NORMAL']).astype(float)

        def warp(pt):
            if i == 18:
                nape = head(pt[:split])
                # Tuck the fibre sheet into the opaque hair at the lower edge.
                nape[:, 2] += profile(nape[:, 1], [
                    (1415, 10), (1424, 10), (1430, 9), (1435, 8.2), (1440, 6.2),
                    (1445, 3.2), (1450, 1.), (1455, 0)])
                return np.vstack((nape, knot(pt[split:])))
            out = head(pt, i in (10, 17))
            if i == 1:
                x, y, z = out.T
                # Blend the central roots into the scalp, with a smooth tangent.
                root = ramp(1418, 1438, y)*ramp(1463, 1443, y)
                out[:, 2] -= 8.1*root*ramp(37, 14, abs(x-2))*ramp(-45, -75, z)
                # Round the corner between the nape and the rising roots.
                adjust = profile(y, [(1416, 0), (1422, 1.4), (1429, 2.65), (1432, 1.94),
                                     (1434, .7), (1435, -.75), (1438, -.9), (1442, -.6),
                                     (1447, 0)])
                out[:, 2] += adjust * ramp(35, 12, abs(x-2)) * ramp(-55, -83, z)
                # Keep the oblique edge tangent to the rise in the overlying sheet.
                inset = profile(y, [(1420, 0), (1426, .25), (1428, .4),
                                    (1432, 2.4), (1438, 3.9), (1442, 3.25),
                                    (1445, 1.72), (1449, 0)])
                out[:, 0] -= np.sign(x-2)*inset*ramp(10, 24, abs(x-2))*ramp(-78, -95, z)
            return out

        q = warp(p)
        if i == 18:
            q[split:, 1] += height - q[split:, 1].max()
        which = (p != q).any(1)
        # Rows are derivatives with respect to input X, Y and Z, so solving
        # this system transports normals by the inverse transpose.
        jac = np.stack([(warp(p+e*.001) - warp(p-e*.001)) / .002
                        for e in np.eye(3)], axis=1)[which]
        aligned = np.linalg.solve(jac, n[which, :, None])[:, :, 0]
        n[which] = aligned / np.linalg.norm(aligned, axis=1, keepdims=True)
        if i in (1, 18):
            # A folded section at the rear of the scalp has inconsistent normals
            # across close layers. Keep the smooth nape tangent on both layers.
            x, y, z = q.T
            band = ramp(1411, 1418, y)*ramp(1456, 1437, y)
            band *= ramp(38, 23, abs(x-2))*ramp(-55, -73, z)
            idx = (band > 0) & which
            root = np.column_stack((.021*(x-2), -.26-.33*ramp(1416, 1432, y), -np.ones(len(x))))
            root = root[idx] / np.linalg.norm(root[idx], axis=1, keepdims=True)
            w = band[idx]
            w[n[idx, 2] > 0] = 1
            v = n[idx] + w[:, None] * (root - n[idx])
            n[idx] = v / np.linalg.norm(v, axis=1, keepdims=True)
        write_dense(g, a['POSITION'], q / 1000)
        write_dense(g, a['NORMAL'], n)
