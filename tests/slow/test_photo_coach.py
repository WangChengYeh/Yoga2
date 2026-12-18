"""Local regression tests: python3 -m unittest discover -s tests/slow -p test_photo_coach.py"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts/coach"))
import photo_coach as coach
import fit_photo_coach as fitter

BASE = ROOT / "public/coaches/man.glb"


class PhotoCoachTests(unittest.TestCase):
    def test_reject_unknown_base_and_reference(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "fake.glb"
            p.write_bytes(b"not glb")
            with self.assertRaisesRegex(ValueError, "Unsupported base"):
                coach.GLB(p)
            img = Path(tmp) / "bad.png"
            Image.new("RGB", (100, 100)).save(img)
            with self.assertRaisesRegex(ValueError, "two square views"):
                coach.load_reference(img)
            with self.assertRaises(ValueError):
                coach.validate_adjustment([0, 0, .1, 0, 0])

    def test_deformation_preserves_weights_and_shared_lip_ear_vertices(self):
        glb = coach.GLB(BASE)
        body = glb.j["meshes"][5]["primitives"]
        before = [glb.read_acc(p["attributes"]["POSITION"]) for p in body]
        weights = [glb.read_acc(p["attributes"]["WEIGHTS_0"]) for p in body]
        coach.deform_head(glb, 1, np.zeros(5))
        after = [glb.read_acc(p["attributes"]["POSITION"]) for p in body]
        self.assertGreater(np.linalg.norm(after[0]-before[0]), .01)
        for p, old in zip(body, weights):
            np.testing.assert_array_equal(glb.read_acc(p["attributes"]["WEIGHTS_0"]), old)
        np.testing.assert_array_equal(before[2], after[2])
        np.testing.assert_array_equal(before[3], after[3])
        # Vertices shared by the outer skin and lips/ears must remain welded in position.
        skin = {tuple(v): after[0][i] for i, v in enumerate(before[0])}
        for k in (1, 4):
            pairs = [(i, skin[tuple(v)]) for i, v in enumerate(before[k]) if tuple(v) in skin]
            self.assertGreater(len(pairs), 0)
            for i, v in pairs:
                np.testing.assert_allclose(after[k][i], v, atol=1e-6)

    def test_known_camera_fit_never_increases_training_error(self):
        points = fitter.model_landmarks(BASE)
        camera = [23, 2, 1, np.log(2800), 250, 460]
        target = fitter.project(points, camera)
        result = fitter.fit(points, target)
        self.assertLess(result["baseline_rmse_px"], .01)
        self.assertLessEqual(result["fitted_rmse_px"], result["baseline_rmse_px"] + 1e-8)
        self.assertEqual(result["identity_status"], "UNVERIFIED_REVIEW_REQUIRED")

    def test_synthetic_reference_produces_rigged_glb_without_private_inputs(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            img = Image.new("RGB", (1774, 887), "#ffffff")
            draw = ImageDraw.Draw(img)
            draw.ellipse((220, 30, 700, 750), fill="#ba8f75")
            draw.ellipse((220, 30, 700, 330), fill="#202020")
            draw.ellipse((1080, 30, 1670, 750), fill="#ba8f75")
            draw.ellipse((1080, 30, 1670, 410), fill="#202020")
            reference = tmp / "reference.png"
            img.save(reference)
            output = tmp / "test.glb"
            clay = tmp / "clay.glb"
            report = coach.build(BASE, reference, output, glasses=True, clay_output=clay)
            self.assertEqual(report["joints"], 52)
            self.assertGreater(report["changed_uv_pixels"], 10000)
            self.assertGreater(report["glasses_triangles"], 0)
            self.assertLess(report["triangles"], 120000)
            glb = coach.GLB(output, require_base=False)
            self.assertEqual(len(glb.j["images"]), 7)
            gray = coach.GLB(clay, require_base=False)
            self.assertEqual(gray.j["skins"], glb.j["skins"])
            self.assertFalse(any(n.get("mesh") == 4 or (n.get("name") == "Glasses-head-skinned" and "mesh" in n) for n in gray.j["nodes"]))
            self.assertEqual(gray.j["accessors"], glb.j["accessors"])
            self.assertTrue(all("uri" not in im for im in glb.j["images"]))
            self.assertTrue(all("uri" not in buf for buf in glb.j["buffers"]))
            self.assertEqual(report["identity_status"], "UNVERIFIED_REVIEW_REQUIRED")


if __name__ == "__main__":
    unittest.main()
