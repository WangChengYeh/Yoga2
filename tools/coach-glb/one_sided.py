"""issue 1534 (「嘴」, dark strokes on her jaw seen from below on an iPhone): her skin drawn from the front side only.
Head and Body are two meshes that meet under the jaw, and their edges overlap there in a zigzag; drawn from both sides,
the back of the overlapping edge shows through as thin dark strokes (the back of a face is lit as if it faced away).
The texture under them is plain skin; with the back side not drawn they are gone. Nothing else changes: no point, no
texture, only the two materials' doubleSided. Every lesson pose was drawn from the front, side, back and below, both
ways, before this went in, to see that no hole opens where only the back of the skin had covered.
usage: one_sided.py in.glb out.glb [Head,Body]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glb_edit import Glb

src, out = sys.argv[1], sys.argv[2]
names = (sys.argv[3] if len(sys.argv) > 3 else 'Head,Body').split(',')
g = Glb(src); done = []
for m in g.j['materials']:
    if m.get('name') in names and m.get('doubleSided'):
        m['doubleSided'] = False; done.append(m['name'])
missing = [n for n in names if n not in [m.get('name') for m in g.j['materials']]]
if missing: sys.exit(f'no material {missing}')
g.save(out)
print('one-sided:', ', '.join(done) or 'already')
