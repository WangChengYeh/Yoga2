"""The pet's face from the photo (read_photo.py's face.png) and the coach's front close-up side by side, the eyes at the same height: compare.jpg beside confirm.jpg."""
import os, sys

import bpy
import numpy as np

folder, confirm = sys.argv[sys.argv.index('--') + 1:]
def load(p): i = bpy.data.images.load(p); w, h = i.size; a = np.empty(w * h * i.channels, np.float32); i.pixels.foreach_get(a); return a.reshape(h, w, i.channels)[::-1][..., :3]
photo, sheet = load(os.path.join(folder, 'face.png')), load(confirm); N = photo.shape[0]
head = sheet[1090:2000, 145:1055]  # confirm.mjs 特寫正面: 1200 x 960 at (0, 1040), its name above it left out
k = (np.arange(N) * head.shape[0] / N).astype(int); coach = head[k][:, k]
both = np.ones((N, 2 * N + 12, 4), np.float32); both[:, :N, :3] = photo; both[:, N + 12:, :3] = coach
out = bpy.data.images.new('both', both.shape[1], N); out.pixels.foreach_set(both[::-1].ravel()); out.filepath_raw = os.path.join(os.path.dirname(confirm), 'compare.jpg'); out.file_format = 'JPEG'; out.save()
print('COMPARE_OK')
