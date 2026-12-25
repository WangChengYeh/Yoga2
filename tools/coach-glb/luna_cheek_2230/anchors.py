"""Compare the cheek surface against #2348 in projected millimetres."""
import sys
from pathlib import Path
import numpy as np
from depth import model, sample, X

levels = [1465, 1450, 1433]
base, new = [sample(model(Path(name))[0], levels) for name in sys.argv[1:]]
for height, old, now in zip(levels, base, new):
    for side in (1, -1):
        u = np.isin(X, [30, 40, 50, 55])
        dz = (now - old)[::side][u]
        section = now[::side][(X >= 30) & (X <= 55)]
        print(height, side, 'change at 30, 40, 50, 55 mm', dz.round(3),
              'largest step', np.diff(section).max().round(3))
        if abs(dz[0]) > .1 or not np.all(np.diff(section) < 0):
            raise ValueError('mouth anchor moved or outer cheek reverses')
