"""Run from this folder on the exported Body Lab renders."""

import unittest
from pathlib import Path
import json
import numpy as np
from quality import edges


class Leg(unittest.TestCase):
    def test_pose(self):
        a, b = [json.loads(Path(f"C{k}/points.json").read_text()) for k in (8, 9)]
        self.assertEqual(a["restHash"], b["restHash"])
        self.assertEqual(a["final"], b["final"])
        for d in (a, b):
            self.assertEqual(d["drift"], 0)
            for points in [d["target"], d["final"]["marks"]]:
                angles = np.degrees(np.arctan2(*np.diff(points[4:7], axis=0).T))
                np.testing.assert_allclose(angles, [22.34, 4.88], atol=0.02)

    def test_shape(self):
        m = np.loadtxt("left.csv", delimiter=",", skiprows=1)
        np.testing.assert_array_equal(m[:, 0], np.arange(60, 176))
        self.assertLess(abs(m[:, 3] - m[:, 1]).mean(), 0.5)
        for inner_outer in (0, 1):
            turns = []
            for k in (8, 9):
                _, e = edges(k)
                x = e[inner_outer]
                t = np.degrees(np.arctan((x[16:] - x[:-16]) / 4))
                turns.append(np.abs(t[16:] - t[:-16]))
            self.assertLess(turns[1].max(), 0.65 * turns[0].max())
            self.assertLess(turns[1].mean(), turns[0].mean())


if __name__ == "__main__":
    unittest.main()
