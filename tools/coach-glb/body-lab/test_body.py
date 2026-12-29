"""Check analytic cross sections and Luna V6's archived geometry."""

import unittest
from pageant_reference import reference_tables
from arcs import load_arcs
from pathlib import Path
import numpy as np
from measure import section, stats, analyze, Model


def box():
    p = np.array(
        [[x, y, z] for y in (-1, 1) for x, z in [(-3, -2), (3, -2), (3, 2), (-3, 2)]]
    )
    return p[
        np.array(
            [
                t
                for a in range(4)
                for b in [(a + 1) % 4]
                for t in [(a, b, b + 4), (a, b + 4, a + 4)]
            ]
        )
    ]


def cut(tri):
    return section(tri, [0, 0, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1])


class Sections(unittest.TestCase):
    def test_rectangle_with_unrelated_loop(self):
        tri = box()
        s = stats(cut(np.vstack([tri, tri + [9, 0, 0]])))
        self.assertEqual((s["width"], s["depth"], s["area"]), (6, 4, 24))
        self.assertAlmostEqual(s["girth"], 20)
        self.assertAlmostEqual(s["skin"], 20)

    def test_open(self):
        with self.assertRaises(ValueError):
            cut(box()[1:])

    def test_concavity(self):
        s = stats(np.array([[0.0, 0], [4, 0], [4, 4], [2, 2], [0, 4]]))
        self.assertAlmostEqual(s["girth"], 16)
        self.assertAlmostEqual(s["area"], 12)
        self.assertGreater(s["skin"], s["girth"])

    def test_fixed_arcs(self):
        comparison = load_arcs()
        self.assertEqual(comparison["images"], [])
        self.assertEqual(len(comparison["sections"]), 5)
        for lines in comparison["sections"].values():
            self.assertEqual(len(lines), 3)
            for line in lines:
                self.assertEqual(len(line), 101)
                self.assertEqual(line[0][2], 0)
                self.assertEqual(line[-1][2], 0)
        hip = comparison["sections"]["髖外側到膝"]
        self.assertEqual([round(max(p[2] for p in line), 1) for line in hip], [6.0, 1.5, 2.7])

    def test_pageant_references(self):
        data = {"cuts": {k: {"girth": v} for k, v in zip(
            ["胸點", "腰", "臀峰", "左大腿", "右大腿"],
            [900, 637.62, 900, 488, 489],
        )}}
        refs = reference_tables(data)
        self.assertEqual(refs["pageant"][1], ["Luna", "90.0", "63.8", "90.0", "0.708"])
        self.assertEqual(refs["pageant"][2][1:], ["85.6", "59.2", "87.4", "0.677"])
        self.assertEqual(refs["pageant"][3][1:], ["85.1", "59.7", "88.4", "0.675"])
        self.assertEqual(refs["thigh"][1][1:], ["48.8", "48.9", "未提供"])
        self.assertEqual(refs["taiwan"][1][1:4], ["86.4", "63.5", "91.4"])
        self.assertEqual(refs["legs"][2][1], "87.01 / 89.92")
        self.assertTrue(refs["legs"][4][1].startswith("— / "))

    def test_luna(self):
        d = analyze(
            Model(
                Path(__file__).resolve().parents[1]
                / "face-lab/baseline/v6/Luna-2924.glb"
            )
        )
        for rows in d["thigh_scan"].values():
            self.assertTrue(0 < rows[0]["pct"] < 50)
            self.assertEqual(rows[-1]["pct"], 100)
            self.assertEqual(max(r["index"] for r in rows), 100)
            self.assertLess(next(r["index"] for r in rows if r["pct"] == 50), 100)
            self.assertLess(max(r["girth"] for r in rows), d["cuts"]["臀峰"]["girth"])
        self.assertEqual(len(d["torso"]), 201)
        self.assertEqual(len(d["cuts"]), 13)
        self.assertAlmostEqual(d["waist_hip"], 0.681035, places=5)
        for k, g in [("胸點", 930.60), ("左上臂", 257.84), ("右上臂", 260.17)]:
            self.assertAlmostEqual(d["cuts"][k]["girth"], g, places=2)
        p = d["proportions"]
        self.assertAlmostEqual(p["shoulder_width"], 316.67, places=2)
        self.assertAlmostEqual(p["head_width"], 166.54, places=2)
        self.assertAlmostEqual(p["shoulder_head"], 1.901, places=3)
        self.assertGreater(p["widest_torso_head"], p["shoulder_head"])
        for s in d["cuts"].values():
            self.assertGreaterEqual(s["skin"] + 1e-6, s["girth"])
            self.assertTrue(0 < s["circularity"] <= 1)


if __name__ == "__main__":
    unittest.main()
