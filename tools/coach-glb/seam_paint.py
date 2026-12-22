"""issue 1534 (thin grey zigzag lines by her eyes, at the tail of her brow and along her jaw, on an iPhone): the seams of her
skin's texture repainted. Her texture is an atlas of islands; along each island's edge the two texels nearest the edge are
darker than the skin a little further in (159, 164, 178, then 183 at the lines by her eyes), and the texels outside it
darker still. On the 3D face two islands meet at a seam, and those rims, drawn half-mixed when the picture is filtered,
make a thin grey line along it, more on a phone, where the app cuts the 4096 pictures to 2048 (src/devices/gpu/textures.js).
Here every rim texel (RIM deep) takes the colour of the nearest texel of its own island just behind the rim, and every texel
outside the islands (PAD out) the colour of the nearest island texel. Nothing deeper in an island is changed.
usage: seam_paint.py in.glb out.glb [Head,Body] [RIM] [PAD]"""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw
from scipy import ndimage
from glb_edit import Glb

def islands(g, prims, w, h):
    """The texels the triangles cover (a texel a triangle's edge passes through is in)."""
    mask = Image.new('L', (w, h), 0); d = ImageDraw.Draw(mask)
    for p in prims:
        UV = g.acc(p['attributes']['TEXCOORD_0']).astype(float) * [w, h]; T = g.acc(p['indices']).reshape(-1, 3).astype(int)
        for t in T: d.polygon([tuple(UV[k]) for k in t], fill=255, outline=255)
    return np.asarray(mask) > 0

def paint(g, material, RIM=2, PAD=12):
    j = g.j; prims = [p for p in j['meshes'][0]['primitives'] if j['materials'][p['material']]['name'] == material]
    ti = j['materials'][prims[0]['material']]['pbrMetallicRoughness']['baseColorTexture']['index']; src = j['textures'][ti]['source']
    users = [m['name'] for m in j['materials'] if m.get('pbrMetallicRoughness', {}).get('baseColorTexture') and j['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source'] == src]
    assert users == [material], f'{material}: its picture is also worn by {users}'
    img = g.image(src); mode = img.mode; A = np.asarray(img.convert('RGB')).copy(); h, w = A.shape[:2]
    m = islands(g, prims, w, h); label, _ = ndimage.label(m)
    depth = ndimage.distance_transform_edt(m)
    rim = m & (depth <= RIM); core = m & (depth > RIM)
    d, (iy, ix) = ndimage.distance_transform_edt(~core, return_indices=True)
    take = rim & (label[iy, ix] == label) & (d <= RIM + 2)              # from its own island, just behind the rim
    A[take] = A[iy[take], ix[take]]
    d, (iy, ix) = ndimage.distance_transform_edt(~m, return_indices=True)
    out = (~m) & (d <= PAD); A[out] = A[iy[out], ix[out]]
    g.set_image(src, Image.fromarray(A).convert(mode))
    return int(take.sum()), int(out.sum())

if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    names = (sys.argv[3] if len(sys.argv) > 3 else 'Head,Body').split(',')
    RIM, PAD = (int(sys.argv[4]) if len(sys.argv) > 4 else 2), (int(sys.argv[5]) if len(sys.argv) > 5 else 12)
    g = Glb(src)
    for n in names: r, o = paint(g, n, RIM, PAD); print(f'{n}: {r} rim texels, {o} outside')
    g.save(dst)
