"""The line of an animal coach's mouth: painted by make_animal.py, cut open by tools/coach-glb/speaking_2223/orange.py."""
import numpy as np


def arc(x, smile):
    """metres above the middle of the nose, x metres to either side. smile 0: the corners hang; 1: a cat's smile, corners up"""
    x = np.abs(x); t = np.clip(x / .055, 0, 1)
    hangs = -.030 - .020 * t * t * (3 - 2 * t) - .05 * x * (x > .03)
    smiles = -.030 - .010 * np.sin(np.pi * np.minimum(x, .050) / .036)
    return hangs + (smiles - hangs) * smile
