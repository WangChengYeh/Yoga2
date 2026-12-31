"""Run with python3 tests/test_luna_checks.py. All damaged GLBs are temporary copies."""
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / 'tools/coach-glb'
LUNA = ROOT / 'public/models/luna-v2.glb'
COVER = 'luna_chin_2230/lip_cover.py'
REFIT = 'luna_cheek_2230/verify_refit.py'
sys.path.insert(0, str(TOOLS))
from weld_seam import Glb, read, write_dense, write_sparse
from luna_willow.compact import save_compact
from face_depth import SKIN, luna
from luna_chin_2230.lip_cover import projected_depth
from luna_mouth import parts, points


class LunaChecks(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.g = Glb(LUNA)
        self.parts = self.g.j['meshes'][0]['primitives']
        self.patch = self.parts[-1]
        self.close = self.patch['targets'][1]['POSITION']

    def save(self, name='bad.glb'):
        path = self.folder / name
        save_compact(self.g, path)
        return path

    def run_tool(self, script, *args, failure=None):
        run = subprocess.run([sys.executable, TOOLS / script, *args], cwd=self.folder,
                             capture_output=True, text=True)
        output = run.stdout + run.stderr
        self.assertEqual(run.returncode, int(failure is not None), output)
        if failure:
            self.assertIn(failure, output)
        return output

    def move_margin(self, mm):
        delta = read(self.g, self.close)
        x = read(self.g, self.patch['attributes']['POSITION'])[:, 0] + delta[:, 0]
        delta[abs(x - .002946) > .029, 2] += mm / 1000
        write_dense(self.g, self.close, delta)

    def test_protruding_cover(self):
        self.run_tool(COVER, LUNA)
        self.move_margin(3)
        self.run_tool(COVER, self.save(), failure='FAIL: LipPatch protrudes')

    def test_submillimetre_step_at_the_lip_line(self):
        # A fixed translation includes the existing setback. Calibrate against
        # the closed face so the damaged copy actually crosses the 0.3 mm limit.
        skin = []
        for name, part in parts(self.g):
            if name not in ('Body', 'Head', 'LipPatch'):
                continue
            triangles = read(self.g, part['indices']).reshape(-1, 3)
            depth = projected_depth(1000 * points(self.g, part), triangles)
            if name == 'LipPatch':
                patch = depth
            else:
                skin.append(depth)
        on = np.isfinite(patch)
        offset = np.max(patch[on] - np.maximum.reduce(skin)[on])
        self.assertTrue(np.isfinite(offset))
        original = read(self.g, self.close).copy()
        for step in (.29, .31):
            delta = original.copy()
            delta[:, 2] += (step - offset) / 1000
            write_dense(self.g, self.close, delta)
            failure = 'FAIL: LipPatch protrudes' if step > .3 else None
            output = self.run_tool(COVER, self.save(), failure=failure)
            if failure:
                self.assertRegex(output, r'\(0\.0, 1\.0\): [1-9]')

    def test_speech_only_protrusion(self):
        key = self.patch['targets'][0]['POSITION']
        delta = read(self.g, key)
        delta[:, 2] += .025
        write_dense(self.g, key, delta)
        output = self.run_tool(COVER, self.save(), failure='FAIL: LipPatch protrudes')
        self.assertIn('(0.0, 1.0): 0', output)
        self.assertRegex(output, r'\(0\.8, 0\.6\): [1-9]')

    def test_refit_requires_the_actual_setback(self):
        self.move_margin(3)
        before = self.save('before.glb')
        after = self.folder / 'after.glb'
        self.run_tool('luna_cheek_2230/refit.py', before, after)
        self.run_tool(REFIT, before, after)
        self.run_tool(REFIT, before, before, failure='no LipPatch margin')
        self.move_margin(-30)
        self.run_tool(REFIT, before, self.save(), failure='not the prescribed LipPatch refit')

    def test_missing_back_hair(self):
        self.run_tool('same_but.py', LUNA, LUNA)
        del self.parts[18]
        self.run_tool('same_but.py', LUNA, self.save(), failure='primitive count')

    def test_tripled_jaw_motion_on_both_head_surfaces(self):
        for index, write in [(1, write_sparse), (15, write_dense)]:
            key = self.parts[index]['targets'][0]['POSITION']
            write(self.g, key, 3 * read(self.g, key))
        output = self.run_tool('same_but.py', LUNA, self.save(), failure='FAIL Head [0/15] mouthOpen')
        self.assertIn('FAIL Head [0/1] mouthOpen', output)

    def test_missing_teeth(self):
        self.run_tool('teeth_rays.py', LUNA)
        del self.parts[16]  # another TeethPhoto, plus two Teeth pieces, still exist
        self.run_tool('teeth_rays.py', self.save(), failure='missing TeethPhoto')

    def test_hidden_teeth(self):
        key = self.parts[16]['attributes']['POSITION']
        teeth = read(self.g, key)
        teeth[:, 2] -= .030
        write_dense(self.g, key, teeth)
        self.run_tool('teeth_rays.py', self.save(), failure='no visible teeth during speech')

    def test_depth_uses_closed_dense_and_sparse_points(self):
        vertices, _ = luna(LUNA)
        offset = 0
        for index in sorted(SKIN):
            part = self.parts[index]
            base = read(self.g, part['attributes']['POSITION']).astype(float)
            delta = read(self.g, part['targets'][1]['POSITION'])
            self.assertTrue(delta.any())
            np.testing.assert_allclose(vertices[offset:offset+len(base), 1:], (base + delta)[:, 1:])
            offset += len(base)
        self.assertEqual(offset, len(vertices))
        key = self.parts[15]['targets'][1]['POSITION']
        write_dense(self.g, key, np.zeros_like(read(self.g, key)))
        self.run_tool('face_depth.py', self.save(), failure='empty mouthClosed on Head 15')

    def test_issue_2437_saved_again_unchanged_it_is_the_same_file(self):
        import glb_edit as E
        again = self.folder / 'again.glb'
        E.Glb(LUNA).save(again)
        self.assertEqual(again.stat().st_size, LUNA.stat().st_size)
        self.assertEqual(again.read_bytes(), LUNA.read_bytes())

    def test_issue_2437_the_chin_step_takes_the_skin_beside_the_mouth_along(self):
        import glb_edit as E
        g = E.Glb(LUNA)
        before = [g.acc(p['attributes']['POSITION']) for p in E.jaw_surfaces(g)]
        self.assertGreater(len(before), 2)
        E.shape_field(g, {'sigma': .016, 'centres': [[0, 1.39, .09], [.03, 1.40, .08]], 'move': [[.001, -.001]] * 2})
        for old, p in zip(before, E.jaw_surfaces(g)):
            self.assertTrue((g.acc(p['attributes']['POSITION']) != old).any())

    def test_issue_2437_before_and_after_any_edit(self):
        body = self.parts[0]['attributes']['POSITION']
        moved = read(self.g, body)
        moved[moved[:, 1] < .5, 0] += .001
        write_dense(self.g, body, moved)
        after = self.save()
        self.run_tool('same_but.py', LUNA, LUNA)
        self.run_tool('same_but.py', LUNA, after, failure='Body')
        self.run_tool('same_but.py', LUNA, LUNA, '--may', 'mouthClosed', failure='nothing there needed it')
        self.parts[0]['material'] = self.parts[1]['material']
        self.run_tool('same_but.py', LUNA, self.save('other.glb'), '--may', 'Body', failure='material')

    def test_issue_2437_skin_turned_over_only_as_she_speaks(self):
        key = self.parts[15]['targets'][0]['POSITION']
        write_dense(self.g, key, -4 * read(self.g, key))
        self.run_tool('same_but.py', LUNA, self.save(), '--may', 'mouthOpen', failure='triangles turned over or flat')

    def test_issue_2437_the_neck_opens_only_with_her_lips_shut(self):
        key = self.parts[0]['targets'][1]['POSITION']
        write_sparse(self.g, key, 1.5 * read(self.g, key))
        self.run_tool('same_but.py', LUNA, self.save(), '--may', 'mouthClosed', failure='FAIL seam head to body')

    def test_issue_2437_the_other_coaches_can_be_compared_too(self):
        for name in ('man', 'orange'):
            glb = ROOT / f'public/coaches/{name}.glb'
            self.assertIn('Fail = 0', self.run_tool('same_but.py', glb, glb))


if __name__ == '__main__':
    unittest.main()
