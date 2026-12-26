"""Local regression tests: python3 -m unittest discover -s tests/slow -p test_photo_coach.py"""
import json
import sys
import tempfile
import unittest
from unittest.mock import patch
from types import SimpleNamespace
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts/coach"))
import photo_coach as coach
import fit_photo_coach as fitter

BASE = ROOT / "public/coaches/man.glb"


class PhotoCoachTests(unittest.TestCase):
    def test_one_photo_cli_generates_and_reviews_by_default(self):
        with tempfile.TemporaryDirectory() as tmp:
            photo = Path(tmp) / "source.jpg"
            output = Path(tmp) / "person.glb"
            Image.new("RGB", (300, 300)).save(photo)
            def reference(source, target):
                self.assertEqual(source, photo)
                Image.new("RGB", (1024, 512)).save(target)
                return "test-provider"
            def build(base, ref, out, **kwargs):
                self.assertEqual(ref, output.with_name("person-reference.png"))
                self.assertIsNone(kwargs["photo"])
                out.write_bytes(b"GLB")
                return {"identity_status": "UNVERIFIED_REVIEW_REQUIRED"}
            with patch.object(coach, "generate_reference", side_effect=reference), \
                 patch.object(coach, "build", side_effect=build), \
                 patch.object(coach, "render_review", return_value={"status": "PASS"}) as review:
                self.assertEqual(coach.main(["--photo", str(photo), "--output", str(output)]), 0)
                review.assert_called_once_with(output)
            report = json.loads(output.with_name("person-build.json").read_text())
            self.assertEqual(report["technical_status"], "PASS")
            self.assertEqual(report["reference_provider"], "test-provider")
            self.assertEqual(report["identity_status"], "UNVERIFIED_REVIEW_REQUIRED")

    def test_review_real_paths_and_stale_artifact_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "person.glb"
            output.write_bytes(b"GLB")
            def render(args, **kwargs):
                self.assertEqual(args[-2], "--review-dir")
                self.assertEqual(Path(args[-3]).resolve(), output.resolve())  # a Mac says /var and /private/var for the same place
                directory = Path(args[-1])
                Image.new("RGB", (1200, 3700)).save(directory / "confirm.jpg")
                Image.new("RGB", (100, 100)).save(directory / "sheet.jpg")
                return SimpleNamespace(returncode=0)
            with patch.object(coach.subprocess, "run", side_effect=render):
                result = coach.render_review(output)
            self.assertEqual(result["status"], "PASS")
            self.assertTrue(all(p.exists() for p in coach.review_paths(output)))
            with patch.object(coach.subprocess, "run", return_value=SimpleNamespace(returncode=1)):
                result = coach.render_review(output)
            self.assertEqual(result["status"], "FAIL")
            self.assertFalse(any(p.exists() for p in coach.review_paths(output)))

    def test_compact_drops_only_dead_image_views(self):
        glb = coach.GLB(BASE)
        image = glb.j["images"][5]
        old = glb.j["bufferViews"][image["bufferView"]]
        start, size = old["byteOffset"], old["byteLength"]
        payload = bytes(glb.binary[start:start+size])
        image["bufferView"] = glb.add_buffer(payload)
        before = [glb.read_acc(i) for i in range(len(glb.j["accessors"]))]
        size_before = len(glb.binary)
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "compact.glb"
            glb.save(out)
            reload = coach.GLB(out, require_base=False)
            self.assertLess(len(reload.binary), size_before)
            for i, old in enumerate(before):
                np.testing.assert_array_equal(reload.read_acc(i), old)
            view = reload.j["bufferViews"][reload.j["images"][5]["bufferView"]]
            start = view["byteOffset"]
            self.assertEqual(reload.binary[start:start+view["byteLength"]], payload)
            packed = out.read_bytes()
            reload.save(out)
            self.assertEqual(out.read_bytes(), packed)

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
