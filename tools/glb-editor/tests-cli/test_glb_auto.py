import importlib.util
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import numpy as np
from test_photo_to_glb import fixture, unpack, texture

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('glb_auto', ROOT/'glb-auto.py')
auto = importlib.util.module_from_spec(spec)
spec.loader.exec_module(auto)


class AutomaticSeams(unittest.TestCase):
    def test_rim_and_padding_leave_core_and_distant_pixels_unchanged(self):
        pixels = np.full((25, 25, 4), 200, dtype=np.uint8)
        pixels[8:17, 8:17, :3] = 100
        mask = np.zeros((25, 25), dtype=bool)
        mask[8:17, 8:17] = True
        pixels[8, 8:17, :3] = 20
        out = auto.repair(pixels, mask, rim=2, pad=3)
        np.testing.assert_array_equal(out[12,12], pixels[12,12])
        np.testing.assert_array_equal(out[8,12,:3], [100,100,100])
        np.testing.assert_array_equal(out[7,12,:3], [100,100,100])
        np.testing.assert_array_equal(out[0,0], pixels[0,0])

    def test_auto_fallback_and_explicit_selection(self):
        with tempfile.TemporaryDirectory() as d:
            src, dst = Path(d)/'in.glb', Path(d)/'out.glb'
            src.write_bytes(fixture())
            cmd = [sys.executable, str(ROOT/'glb-auto.py'), str(src), str(dst)]
            r = subprocess.run(cmd, capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            dst.unlink()
            r = subprocess.run(cmd+['--materials','0'], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            old, ob = unpack(src.read_bytes())
            new, nb = unpack(dst.read_bytes())
            self.assertEqual(old['meshes'], new['meshes'])
            self.assertEqual(old['accessors'], new['accessors'])
            np.testing.assert_array_equal(texture(old, ob, 1), texture(new, nb, 1))
            self.assertNotEqual(subprocess.run(cmd+['--materials','0'], capture_output=True).returncode, 0)


if __name__ == '__main__':
    unittest.main()
