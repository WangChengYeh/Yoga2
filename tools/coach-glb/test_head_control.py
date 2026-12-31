"""Regression tests for front jaw diagnostics. No model download or Chrome required."""
import unittest

import numpy as np

from compare_views import JAW, MM, jaw_control, over


class JawControl(unittest.TestCase):
    def setUp(self):
        self.points = np.zeros((478, 2))
        x = np.linspace(-155, 155, len(JAW))
        self.points[JAW] = np.c_[450+x, 1090-x*x/240]

    def test_identical(self):
        result = jaw_control(self.points, self.points.copy())
        self.assertEqual(result['mean_mm'], 0)
        self.assertEqual(result['p90_mm'], 0)
        self.assertEqual(result['model_deg'], result['picture_deg'])

    def test_signed_chin_offset(self):
        raised = self.points - [0, 6*MM]
        self.assertEqual(jaw_control(self.points, raised)['chin_drop_mm'], 6)
        self.assertEqual(jaw_control(raised, self.points)['chin_drop_mm'], -6)

    def test_control_cannot_excuse_a_sharp_depth_corner(self):
        got = dict(turn=0, degrees=0, corner=32.7, mm={'jaw and chin': [10.42, 14.24]},
                   landmark_control=jaw_control(self.points, self.points))
        got['corner in the picture'] = 16.2
        errors = over('front', got)
        self.assertEqual(len(errors), 2)
        self.assertIn('depth edge', errors[0])
        self.assertIn('P90 14.24', errors[1])


if __name__ == '__main__':
    unittest.main()
