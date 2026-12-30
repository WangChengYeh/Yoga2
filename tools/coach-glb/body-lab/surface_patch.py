"""Luna C5S Body material corrections. Bind-space distances in millimetres."""
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from arm_finish import samples, pack_body
from weld_seam import prim, read


def fade(t):
    t = np.clip(t, 0, 1)
    return t*t*(3-2*t)


def local_mean(points, colors, radius):
    # Splat and interpolate in 3D to join adjacent surfaces across UV charts.
    pitch = max(1, radius/3)
    coords = (points - points.min(0))/pitch
    shape = np.ceil(coords.max(0)).astype(int) + 1
    index = tuple(coords.round().astype(int).T)

    def project(values):
        grid = np.zeros(shape)
        np.add.at(grid, index, values)
        blur = nd.gaussian_filter(grid, radius/pitch, mode='constant')
        return nd.map_coordinates(blur, coords.T, order=1)

    weight = project(1)
    return np.column_stack([project(c)/weight for c in colors.T])


def paint(g):
    body = prim(g, 'Body')
    src = g.image(0)
    if src.size != (3960,3960) or g.j['images'][0]['bufferView'] != 6:
        raise ValueError('Expected Luna Body atlas')
    rgb = np.asarray(src)
    out = rgb.copy()
    mask = np.zeros(rgb.shape[:2], bool)
    positions = read(g, body['attributes']['POSITION']).astype(float)*1000
    uv = read(g, body['attributes']['TEXCOORD_0'])*src.size-.5
    faces = read(g, body['indices']).reshape(-1,3)
    indices, xyz = [np.concatenate(r) for r in zip(*samples(positions,uv,faces,full=True))]
    a,b = indices.T
    colors = rgb[b,a].astype(float)
    result = colors.copy()
    x,y,z = xyz.T

    def brush(region, gain, sigma):
        idx = np.flatnonzero(region)
        amount = gain(idx)
        result[idx] += amount[:,None]*(local_mean(xyz[idx], colors[idx], sigma)-result[idx])

    for sign in (-1,1):
        w = sign*x
        # Elbows, wrists, lower legs. Keep nails and toes distinct from each other.
        brush((w>218)&(w<607),lambda i:fade(np.minimum(w[i]-254,583-w[i])/55),7)
        brush((w>0)&(y<204),lambda i:fade((y[i]-39)/40)*fade((193-y[i])/52),8)
        brush((w>0)&(y<92),lambda i:.87*fade((82-y[i])/32),1.6)
        brush((w>0)&(y>205)&(y<657),lambda i:.44*fade(np.minimum(y[i]-215,650-y[i])/40),2.6)
        brush((w>565),lambda i:.45*fade((w[i]-568)/55),1.6)
        brush((w>0)&(y>667)&(y<712),lambda i:.78*fade((20-abs(y[i]-690))/10),1.1)
    # The dark shorts meet skin on several disjoint UV islands. Extend the clean
    # colours on each side to a common, antialiased edge without mixing in seams.
    band = np.flatnonzero(abs(y-980.5)<8)
    mix = fade((y[band]-979.35)/2.3)[:,None]
    def edge(upper):
        take = np.flatnonzero(((y>985)&(y<991)) if upper else ((y>969)&(y<976)))
        _, ids = cKDTree(xyz[take]).query(xyz[band], k=12)
        return np.median(colors[take[ids]],axis=1)
    target = edge(True)*mix + edge(False)*(1-mix)
    result[band] += fade((8-abs(y[band]-980.5))/3)[:,None]*(target-result[band])
    out[b,a] = result.round().astype(np.uint8)
    mask[b,a] = np.any(out[b,a]!=rgb[b,a],axis=1)
    pack_body(g, body, src, rgb, out, mask)
