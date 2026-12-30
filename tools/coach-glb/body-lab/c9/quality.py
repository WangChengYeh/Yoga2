import json, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d as gauss


def edges(k):
    im = np.asarray(Image.open(f"C{k}/sheet.png"))[:, :, 3] > 127
    y = np.arange(265, 361, 0.25)
    mask = im[((y - 64) * 4).astype(int), 320:]
    return y, gauss(
        np.array([270 + mask.argmax(1) * 0.25, 365 - mask[:, ::-1].argmax(1) * 0.25]),
        4,
        axis=1,
    )


if __name__ == "__main__":
    for k in (8, 9):
        y, e = edges(k)
        for x in e:
            t = np.degrees(np.arctan((x[16:] - x[:-16]) / 4))
            d = abs(t[16:] - t[:-16])
            print(
                k,
                round(d.max(), 2),
                y[16:-16][d.argmax()],
                round(d.mean(), 2),
                round(np.sum(abs(np.diff(t))), 1),
            )
        print(np.c_[y, e.T][48:240:12])
