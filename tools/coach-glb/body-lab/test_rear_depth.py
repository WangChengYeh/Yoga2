"""Body Lab rear projection tests, issue 3112."""
import unittest
import numpy as np
from rear_depth import rear, X, Y


class RearDepth(unittest.TestCase):
    def test_nearest_visible_surface_and_registration(self):
        # Rear-facing camera looks down +Z. Include a sloped rear triangle and
        # another surface behind it. Swapping draw order must have no effect.
        tri = np.array([[1, 1000, -10], [5, 1000, -14], [1, 1004, -10]])
        other = tri + [0, 0, 40]
        depth = rear([tri, other])
        np.testing.assert_equal(depth, rear([other, tri]))
        self.assertEqual(depth[Y == 1001][:, X == 2].item(), 11)
        self.assertTrue(np.isnan(depth[Y == 1001][:, X == -2].item()))
        self.assertLess(np.argmax(X == 2), np.argmax(X == 0))

    def test_difference_only_where_both_surfaces_exist(self):
        tri = np.array([[0, 900, -40], [8, 900, -40], [0, 908, -40]])
        diff = rear([tri + [2, 0, -5]]) - rear([tri])
        self.assertEqual(diff[Y == 901][:, X == 4].item(), 5)
        for x in (1, 8):
            self.assertTrue(np.isnan(diff[Y == 901][:, X == x].item()))


if __name__ == '__main__':
    unittest.main()
