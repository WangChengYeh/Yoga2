"""Validate #2230 scope and skin continuity against the shipped #2273 mesh."""

import sys
from hashlib import sha256
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "luna_chin_2230"))
from verify_head import Glb, read, seam, poses, STATES, require
from refine import BASE


def cheek_widths(g):
    """Widths in mm at three heights, intersecting the actual closed-mouth triangles.

    Work on the front of the head and body only. The cut at z=16 mm
    excludes strands, ears and the back of the neck from this diagnostic.
    """
    triangles = []
    for part in g.j["meshes"][0]["primitives"][:2]:
        rest = read(g, part["attributes"]["POSITION"])
        closed = read(g, part["targets"][1]["POSITION"])
        faces = read(g, part["indices"]).reshape(-1, 3)
        triangles.append((rest + closed)[faces] * 1000)
    triangles = np.concatenate(triangles)
    start = triangles.reshape(-1, 3)
    end = np.roll(triangles, 1, axis=1).reshape(-1, 3)
    for height in (1450, 1430, 1410):
        crosses = (start[:, 1] <= height) & (height < end[:, 1])
        a, b = start[crosses], end[crosses]
        t = (height - a[:, 1]) / (b[:, 1] - a[:, 1])
        points = a + (b - a) * t[:, None]
        yield np.ptp(points[points[:, 2] >= 16, 0])


def verify(source, output):
    require(sha256(source.read_bytes()).hexdigest() == BASE, "wrong input GLB")
    old, new = Glb(source), Glb(output)

    def scene(g):
        return {k: v for k, v in g.j.items() if k not in ("accessors", "buffers", "bufferViews")}

    require(scene(old) == scene(new), "rig, material, mesh or scene metadata changed")
    parts = old.j["meshes"][0]["primitives"]
    editable = {
        parts[i]["attributes"][attr] for i in (0, 1, 15, 17, 18) for attr in ("POSITION", "NORMAL")
    }
    editable.update(parts[17]["attributes"][key] for key in ("COLOR_0", "TEXCOORD_0"))
    key = parts[18]["attributes"]["TEXCOORD_0"]
    editable.add(key)
    original = read(old, key)
    expected = original.copy()
    expected[original[:, 1] > 0.8] -= np.array([784, 3328]) / 4096
    require(np.array_equal(expected, read(new, key)), "knot UV translation")
    # No other triangle may sample the newly assigned patch.
    import cv2

    used = np.zeros((4096, 4096), np.uint8)
    for part in parts:
        if old.j["materials"][part["material"]]["name"] != "Head":
            continue
        pos = read(old, part["attributes"]["TEXCOORD_0"]) * 4096
        for face in pos[read(old, part["indices"]).reshape(-1, 3)].astype(np.int32):
            cv2.fillConvexPoly(used, face, 1)
    require(not used[64:448, 848:1360].any(), "knot overlaps an existing island")
    require(len(old.j["accessors"]) == len(new.j["accessors"]), "accessor count")
    for i, acc in enumerate(old.j["accessors"]):
        for k in ("type", "count", "componentType", "normalized"):
            require(acc.get(k) == new.j["accessors"][i].get(k), f"accessor {i}: {k}")
        value = read(new, i)
        require(np.isfinite(value).all(), f"nonfinite {i}")
        if i not in editable:
            require(np.array_equal(read(old, i), value), f"unexpected edit to accessor {i}")
    for i, image in enumerate(old.j["images"]):
        if i not in (1, 3):
            key = image["bufferView"]
            require(old.views[key] == new.views[key], f"unexpected edit to image {i}")
    require(
        np.array_equal(np.asarray(old.image(3))[:146], np.asarray(new.image(3))[:146]),
        "brows or lashes repainted",
    )
    print(
        "Rig, indices, skin weights, mouth deltas, LipPatch, clothing atlas, lashes and brows unchanged"
    )

    for name, model in (("before", old), ("after", new)):
        print(
            name,
            "closed widths at y=1450/1430/1410 mm",
            np.array(list(cheek_widths(model))).round(2),
        )

    body, head = parts[:2]
    a, b = np.asarray(seam(old, parts)).T
    require(
        len(a) == 229 and np.array_equal(poses(new, body)[:, a], poses(new, head)[:, b]),
        "opened seam",
    )
    for key in ("NORMAL", "COLOR_0"):
        require(
            np.array_equal(
                read(new, body["attributes"][key])[a], read(new, head["attributes"][key])[b]
            ),
            key + " seam",
        )
    print(
        len(a), "matched seam pairs at rest and in both morph targets, identical normals and colors"
    )

    for i in (0, 1, 15, 17, 18):
        part = parts[i]
        before, after = poses(old, part), poses(new, part)
        faces = read(old, part["indices"]).reshape(-1, 3)
        displacement = (after[0] - before[0]) * 1000
        if i == 18:
            require(not displacement[original[:, 1] <= 0.8].any(), "moved the nape")
            require(not displacement[:, (0, 2)].any(), "moved knot horizontally")
            require(
                displacement[:, 1].min() >= 0 and displacement[:, 1].max() <= 2.851, "knot height"
            )
        low = before[0, :, 1] < 1.36
        require(not displacement[low].any(), "moved below the neck")
        key = part["attributes"]["NORMAL"]
        require(
            np.array_equal(read(old, key)[low], read(new, key)[low]),
            "changed normal below the neck",
        )
        print(
            i,
            "vertices moved",
            np.count_nonzero(np.any(displacement, axis=1)),
            "maximum |delta| per axis (mm)",
            np.abs(displacement).max(0).round(3),
        )
        for op, cl in STATES:

            def area(positions):
                p, x, y = positions
                a, b, c = (p + op * x + cl * y)[faces].transpose(1, 0, 2)
                return np.cross(b - a, c - a)

            src, dst = area(before), area(after)
            require(not np.any(src.any(1) & ~dst.any(1)), f"collapsed triangle in {i}")
            if i != 17:
                require(np.all((src * dst).sum(1) >= 0), f"reversed surface in {i}")
            else:
                # Free-standing double-sided ribbons change facing as they
                # are combed. Check the two triangles of every quad together.
                pairs = dst.reshape(-1, 2, 3)
                require(np.all((pairs[:, 0] * pairs[:, 1]).sum(1) > 0), "folded ribbon quad")
    print(
        len(STATES),
        "expressions checked, no new collapses, reversed skin triangles or folded ribbon quads",
    )


if __name__ == "__main__":
    verify(Path(sys.argv[1]), Path(sys.argv[2]))
