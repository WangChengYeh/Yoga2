"""Groom Luna's existing fringe ribbons and comb the nape upwards in scalp space."""
import numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import PchipInterpolator, LinearNDInterpolator
from scipy.ndimage import binary_dilation, gaussian_filter1d
from scipy.spatial import cKDTree
from weld_seam import read, write_dense


def _ramp(a, b, x):
    q = np.clip((x - a)/(b - a), 0., 1.)
    return q*q*(3-2*q)


def _surface(g, points, keep=None):
    """Sample the selected Head positions on both sides of its UV seams, in mm."""
    mesh = g.j['meshes'][0]['primitives'][1]
    uv = g.acc(mesh['attributes']['TEXCOORD_0']).astype(float) * 4096 - .5
    faces = g.acc(mesh['indices']).reshape(-1, 3)
    x, y, z = points.T
    angle = np.abs(np.degrees(np.arctan2(x-2, -z-27)))
    if keep is None:
        keep = (y < 1478) & (z < -36) & (angle < 77)
    faces = faces[keep[faces].any(1)]
    result = []
    for first in range(0, len(faces), 750):
        batch = faces[first:first+750]
        triangles = uv[batch]
        lo = np.ceil(triangles.min(1)).astype(int)
        dims = np.floor(triangles.max(1)).astype(int) - lo + 1
        span = dims.prod(1)
        parent = np.repeat(np.arange(len(batch)), span)
        offset = np.arange(len(parent)) - (np.cumsum(span)-span)[parent]
        pixels = lo[parent] + np.c_[offset % dims[parent, 0], offset // dims[parent, 0]]
        a, b, c = triangles.transpose(1, 0, 2)
        u, v, r = b-a, c-a, pixels-a[parent]

        def cross(p, q):
            return p[:, 0]*q[:, 1] - p[:, 1]*q[:, 0]

        den = cross(u, v)[parent]
        den[abs(den) < 1e-10] = np.nan
        s, t = cross(r, v[parent])/den, cross(u[parent], r)/den
        weights = np.c_[1-s-t, s, t]
        ok = np.min(weights, axis=1) >= -1e-7
        xyz = np.einsum('ij,ijk->ik', weights[ok], points[batch[parent[ok]]])
        result.append(np.c_[pixels[ok], xyz])
    return np.concatenate(result)


def _nape(g, scalp):
    atlas = np.array(g.image(1))
    data = _surface(g, scalp)
    x, y, z = data[:, 2:].T
    angle = np.degrees(np.arctan2(x-2, -z-27))
    # A single continuous hairline about the neck. Preserve the locks behind
    # the ears, and blend out before the lower edge of the Head primitive.
    arc = PchipInterpolator([0, 14, 29, 42, 53, 61, 69, 76],
                            [1424.8, 1428.1, 1429.2, 1433.4, 1441.2, 1447.1, 1452.6, 1457])
    h = y - arc(abs(angle))
    # Extend the darker roots farther up at the centre, where they lie
    # directly below the gathered shell when viewed from behind.
    extra = 11*_ramp(40, 15, abs(angle))
    band = _ramp(76, 71, abs(angle)) * _ramp(-38, -27, h) * _ramp(18+extra, 9+extra, h)
    band *= _ramp(-36, -44, z) * _ramp(1398.6, 1401.8, y)
    keep = band > 0
    col, row = data[keep, :2].astype(int).T
    old = atlas[row, col].astype(float)
    h, a, y = h[keep], angle[keep], y[keep]
    # Follow the comb towards the knot. Local variations lie along the
    # strands, not across the atlas seam or along a hard cut at the neck.
    flow = a + np.tanh(a*.040)*(.69*h - .002*h*h)
    flow += .58*np.sin(.21*a + .070*h) + .23*np.sin(.43*a + .13*h)
    grain = (np.sin(8*flow) + .74*np.sin(13.6*flow + .047*y)
             + .83*np.sin(4.2*flow) + .62*np.sin(1.65*flow))
    tips = .94*np.sin(1.76*flow) + .76*np.cos(.84*flow) + 1.25*grain
    tips += 1.12*np.cos(.27*a) + 1.3*np.sin(.118*a)
    # Layer short and long flyaways. Adjacent locks gather into slightly
    # offset arcs along the neck, leaving air between the finer fibres.
    lock = 1.58*np.sin(.32*a + .4) - 1.52*np.cos(.21*a - .33)
    fine = flow + .22*np.sin(.12*h - .027*a) + .65*np.sin(.41*a - .16*h)
    tips += lock + .58*np.sin(7.83*fine)
    density = _ramp(-11.6, 9.9, h + tips)
    density += .15*(_ramp(-14., 14., h + 3.6*np.sin(4.11*fine)) - density)
    # Feather the edge with sparse, longer strands that follow the swept roots.
    wisps = np.maximum(0, np.sin(4.16*fine + 1.4*np.sin(.71*fine)))**4
    fall = h + lock + 3.2*np.cos(.36*flow) + 1.4*np.sin(.94*flow)
    density += (1-density)*.29*wisps*_ramp(-19., -5., fall)
    # Shadow under the gathered locks. Avoid a light strip between the
    # opaque bulk and the hairs combed up from the neck.
    under = _ramp(-10., 7., h + .35*tips)
    density += (1-density)*.81*under
    skin = np.array([226., 183., 164.]) - _ramp(16, 52, abs(a))[:, None]*7
    skin -= (_ramp(46, 73, abs(a))*_ramp(1406, 1434, y))[:, None] * [66, 54, 50]
    brown = np.array([44., 29., 22.]) + grain[:, None]*[6.5, 5., 4.3]
    # The old material's tonal variation can continue inside the roots.
    centre = _ramp(31, 12, abs(a))
    original = _ramp(74, 45, old[:, 0]) * _ramp(3+14*centre, 11+12*centre, h)
    brown += (old-brown)*original[:, None]
    rgb = skin + (brown-skin)*density[:, None]
    # This JPEG is 4:2:0. Preserve a warm cast on the fine hairs in
    # the centre part where narrow UV charts meet.
    warm = 4*density*(1-density)*_ramp(38, 7, abs(a))
    rgb += warm[:, None]*[11., -3., -7.]
    rgb = old + (rgb-old)*band[keep, None]
    atlas[row, col] = np.clip(np.rint(rgb), 0, 255).astype('u1')
    # Extend the texture into the empty chart gutters so sampling near
    # the seam does not pick up the previous hair colour.
    occupied = np.zeros(atlas.shape[:2], bool)
    occupied[row, col] = True
    # The 4:2:0 writer can change colour only for fully covered groups
    # of blocks. Give the tiny charts behind the hairline a wider gutter,
    # reserving the UVs of every other chart and its own filter margin.
    head = g.j['meshes'][0]['primitives'][1]
    uv = g.acc(head['attributes']['TEXCOORD_0']).astype(float)*4096
    charts = Image.new('L', (4096, 4096))
    painter = ImageDraw.Draw(charts)
    for tri in uv[g.acc(head['indices']).reshape(-1, 3)]:
        painter.polygon(tuple(tri.ravel()), fill=1)
    protected = binary_dilation((np.asarray(charts) > 0) & ~occupied, iterations=3)
    extra = binary_dilation(occupied, iterations=24) & ~occupied & ~protected
    extra |= binary_dilation(occupied, iterations=3) & ~occupied
    yy, xx = np.where(extra)
    near = cKDTree(np.c_[row, col]).query(np.c_[yy, xx])[1]
    atlas[yy, xx] = atlas[row[near], col[near]]
    return atlas


def _fibres(g):
    """Coverage within the three existing UV swatches, separate from the brows."""
    atlas = np.array(g.image(3))
    rng = np.random.default_rng(2230)
    # These are separate regions of the 512-square LashesBrows map. Sample
    # sub-texel strand edges analytically for antialiasing at either zoom.
    for left, width, count, gauge in [(2, 211, 174, 1.38),
                                      (217, 166, 18, 1.82),
                                      (388, 121, 9, 1.67)]:
        t = np.arange(361)[:, None] / 360
        x = np.arange(width)[None, :] + .5
        alpha = np.zeros((361, width))
        tone = np.zeros_like(alpha)
        for k in range(count):
            j = (k+rng.random())/count - .5
            t0 = rng.uniform(.005, .09)
            t1 = rng.uniform(.79, 1.09 if left > 100 else 1.0)
            offset, curl, drift = rng.normal(size=3)
            centre = .5 + j*(.72+.15*t-.17*t*t)
            centre += .044*offset*np.sin(np.pi*t) + .14*drift*t*t
            centre += .013*curl*np.sin(4.7*t + 2*j) + .009*np.sin(12*j + 3*t)
            centre = np.clip(centre, -.2, 1.2)
            spread = gauge*rng.uniform(.48, 1.63)*(1-.32*t)*_ramp(t1, t1-.23, t)
            edge = np.clip(.5+.5*spread-abs(x-width*centre), 0., 1.)
            strand = edge * _ramp(t0, t0+.11, t) * _ramp(t1, t1-.10, t)
            strand *= _ramp(.998, .938, t)
            strand *= _ramp(1, 8, x)*_ramp(width-1, width-8, x)
            if left > 100:
                # Taper flyaways independently so a few hairs continue
                # below the wisp, with no shared line at their tips.
                strand *= rng.uniform(.54, .88) * (1 - .24*_ramp(.55, .99, t))
            shade = rng.normal()*5 + 16*np.exp(-((t-.32-.15*j)/.078)**2)
            shade += 6*np.exp(-((t-.69+.07*j)/.11)**2)
            tone += (shade-tone)*strand
            alpha += (1-alpha)*strand
        zone = atlas[146:507, left:left+width]
        base = np.array([44, 25, 18]) if left < 100 else np.array([57, 33, 24])
        zone[:, :, :3] = np.rint(np.clip(base + tone[:, :, None]*[1., .76, .63], 4, 92))
        zone[:, :, 3] = np.rint(255*alpha)
    g.set_image(3, Image.fromarray(atlas))


def _fringe(g):
    a = g.j['meshes'][0]['primitives'][17]['attributes']
    uv = read(g, a['TEXCOORD_0'])
    p = read(g, a['POSITION']).astype(float)*1000
    c = read(g, a['COLOR_0'])
    n = read(g, a['NORMAL'])
    # Sample the outer forehead in the current sculpt. Draw the forward
    # fringe down along that surface without moving the brow or skin.
    head = g.j['meshes'][0]['primitives'][1]['attributes']
    scalp = read(g, head['POSITION']).astype(float)*1000
    x, y, z = scalp.T
    forehead = (y > 1498) & (y < 1596) & (abs(x-2) < 66) & (z > 39)
    skin = LinearNDInterpolator(scalp[forehead, :2], z[forehead])
    starts = np.flatnonzero(np.r_[True, np.diff(uv[:, 1]) < -.5])
    assert len(starts) == 23
    for i, ids in enumerate(np.split(np.arange(len(p)), starts[1:])):
        side = -1 if i < 12 else 1
        group = i if i < 12 else i-12
        t = (uv[ids, 1]*512-146.5)/360
        # Ease individual curls apart at the temples. Keep the crown roots
        # where they have been fitted to the rounded scalp.
        if group in (3, 4, 5, 9, 10):
            bend = _ramp(.16, .85, t)
            bend *= np.sin(4.4*t+.85*group+side*.25)
            p[ids, 0] += side * (bend*.81 - .8*t*t)
            p[ids, 2] += _ramp(.12, .70, t) * (1.5 - .75*bend)
        if group in (6, 7, 8, 11):
            s = _ramp(.17, .64, t)
            p[ids, 0] += side*s*{6: 2., 7: -2., 8: 3.2, 11: -1.4}[group]
            p[ids, 1] += s*{6: 3., 7: 4., 8: 6., 11: 6.}[group]
            p[ids, 2] += .7*s
        if group in (0, 1, 2, 6, 7, 8, 11):
            depth = {0: 2., 1: 4., 2: 4.4, 6: 4.8, 7: 1.7, 8: 3.5, 11: 3.8}[group]
            _, h, z = p[ids].T
            p[ids, 2] -= depth*_ramp(32, 68, z)*_ramp(1512, 1536, h)*_ramp(1577, 1550, h)
        if group in (6, 7, 8, 11):
            x, y, z = p[ids].T
            shell = skin(p[ids, :2])
            margin = {6: 2.7, 7: 1.6, 8: 3.3, 11: 2.0}[group]
            weight = _ramp(1510, 1529, y)*_ramp(1584, 1560, y)
            weight *= _ramp(62, 38, abs(x-2))
            p[ids, 2] -= weight*np.nan_to_num(np.maximum(0, z-shell-margin))
        if group in (2, 3, 4, 5, 9, 10):
            # Keep the loose ribbons close to the temples and cheek.
            h = p[ids, 1]
            inward = {2: 3., 3: 5., 4: 9.2, 5: 9., 9: 2.5, 10: 4.}[group]
            p[ids, 0] -= side*inward*_ramp(1560, 1510, h)
        if group == 4:
            p[ids, 2] -= 3.6*_ramp(1515, 1460, p[ids, 1])
        opacity = np.minimum(255, 1.20*c[ids, 3])
        if group == 10:
            opacity *= _ramp(.34, .06, t)
        if group == 5:
            # Leave one fine wisp between temple and ear.
            p[ids, 0] -= side * 2.25*_ramp(.06, .55, t)
            p[ids, 2] -= 5.4*_ramp(.12, .63, t)
            opacity *= .66
        if group == 3:
            p[ids, 0] += side * 1.1*_ramp(.32, .82, t)
            p[ids, 1] -= 7.7*_ramp(.55, .95, t)
        if group in (3, 4, 9):
            opacity = np.minimum(255, 1.08*c[ids, 3])
        if group in (4, 5):
            opacity *= .90
        if group in (6, 7, 8, 11):
            opacity *= .76 if group in (6, 8) else .88
        if group in (0, 1):
            opacity *= (1.0 - .25*_ramp(.24, .60, t))
        c[ids, 3] = np.rint(opacity)
        grid = p[ids].reshape(-1, 7 if group < 2 else 5, 3)
        if group >= 2:
            # Straighten the path of the lock without flattening its cross
            # section. The cheek locks hang more vertically than the fringe.
            lateral = group in (3, 4, 5, 9, 10)
            centre = grid.mean(axis=1)
            f = np.linspace(0., 1., len(grid))
            smooth = gaussian_filter1d(centre, 4.9 if lateral else 2.7, axis=0)
            blend = _ramp(.08, .3, f) * _ramp(1.02, .84, f)
            grid += ((smooth-centre)*blend[:, None])[:, None, :]
            p[ids] = grid.reshape(-1, 3)
        normal = np.cross(np.gradient(grid, axis=0), np.gradient(grid, axis=1))
        normal = normal.reshape(-1, 3)
        n[ids] = normal / np.linalg.norm(normal, axis=1, keepdims=True)
    write_dense(g, a['NORMAL'], n)
    write_dense(g, a['POSITION'], p*.001)
    write_dense(g, a['COLOR_0'], c)


def _smooth_roots(g):
    # Blend away the dark horizontal strip cast by an abrupt bend in
    # the shading normals just above the shared head/body boundary.
    # Keep the seam and all geometry intact.
    a = g.j['meshes'][0]['primitives'][1]['attributes']
    x, y, z = read(g, a['POSITION']).astype(float).T*1000
    n = read(g, a['NORMAL'])
    blend = _ramp(1405.8, 1409., y)*_ramp(1422., 1416., y)
    blend *= _ramp(-48., -68., z)*_ramp(49., 30., abs(x-2.))
    valid = blend > 0
    target = np.c_[(.007+.014*_ramp(1408, 1418, y))*(x-2),
                   -.274-.12*_ramp(1414, 1425, y), -np.ones_like(y)][valid]
    target /= np.linalg.norm(target, axis=1, keepdims=True)
    moved = n[valid]+blend[valid, None]*(target-n[valid])
    n[valid] = moved/np.linalg.norm(moved, axis=1, keepdims=True)
    write_dense(g, a['NORMAL'], n)


def strands(g, blocks, scalp):
    """Apply once after crown(), with the original Head vertices in mm."""
    # Reuse the original masked JPEG writer, with the nape-specific
    # coefficient filter for its 4:2:0 input.
    from luna_mei_2179.model import patch_jpeg
    head = g.j['images'][1]['bufferView']
    g.views[head] = patch_jpeg(g.views[head], _nape(g, scalp), blocks)
    _fibres(g)
    _fringe(g)
    _smooth_roots(g)
