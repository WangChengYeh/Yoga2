"""Check #2232 shot pairs and record the exact inputs and outputs for review."""
from hashlib import sha256
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
VIEWS = ('front', 'side', 'back')
POSES = ('squat', 'warrior', 'lunge', 'tree', 'fold')
HOLDS = [f'{pose}-{side}{crop}' for pose in POSES
         for side in ('left', 'right') for crop in ('', '-knee')]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def check(job):
    result = job / 'result'
    report = {
        'model_sha256': {tag: digest(job / f'{tag}.glb') for tag in ('before', 'after')},
        'reference_sha256': {view: digest(HERE / f'ai-{view}.png') for view in VIEWS},
        'changed_leg_pixels': {}
    }
    require(len(set(report['model_sha256'].values())) == 2, 'duplicate source and candidate')
    maximum = 0.
    report['tree_joint_delta_mm'] = {}
    report['over_0_01_mm'] = []
    for mode, keys in (('standing', VIEWS), ('holds', HOLDS)):
        shots = [json.loads((job / tag / f'{mode}.json').read_text()) for tag in ('before', 'after')]
        require(all(set(data) == set(keys) for data in shots), f'{mode} labels')
        for key in keys:
            a, b = (data[key] for data in shots)
            for field in ('id', 'side', 'time', 'yaw', 'w', 'h', 'pixelsPerMetre'):
                require(a.get(field) == b.get(field), f'{key} mismatched {field}')
            # A full-body hold is centered on its own bounding box. Compare joint
            # positions in world mm even when the outermost silhouette moves.
            require(a['joints'].keys() == b['joints'].keys() and len(a['joints']) == 8,
                    f'{key} hip, knee, ankle and toe labels')
            for joint, original in a['joints'].items():
                change = np.linalg.norm(np.subtract(original['mm'], b['joints'][joint]['mm']))
                if key.startswith('tree-'):
                    # rig.js treeFoot fits the lifted sole to the actual thigh.
                    # Report all shifts, including the adaptive toes. The foot
                    # on the floor must stay fixed up to floating point precision.
                    planted = 'Right' if key.startswith('tree-left') else 'Left'
                    report['tree_joint_delta_mm'].setdefault(key, {})[joint] = float(change)
                    if joint in (planted + 'Foot', planted + 'ToeBase'):
                        require(change < 1e-8, f'{key} planted {joint} moved by {change} mm')
                else:
                    require(change < 1e-8, f'{key} {joint} moved by {change} mm')
                if change >= .01:
                    report['over_0_01_mm'].append([key, joint, float(change)])
                maximum = max(maximum, float(change))
            images = []
            for tag in ('before', 'after'):
                with Image.open(job / tag / f'{key}.png') as image:
                    require(image.size == (a['w'], a['h']), f'{tag} {key} image dimensions')
                    images.append(np.array(image.convert('RGB'), dtype=np.int16))
            if mode == 'standing':
                delta = np.abs(images[0][1045:1548] - images[1][1045:1548])
                changed = int((delta.max(axis=2) > 8).sum())
                require(changed > 100, f'{key} has no visible leg change')
                report['changed_leg_pixels'][key] = changed
    report['maximum_joint_delta_mm'] = maximum
    report['paired_shots'] = len(VIEWS) + len(HOLDS)
    boards = [f'{kind}-{view}.jpg' for view in VIEWS for kind in ('standing', 'legs')]
    boards += [f'pose-{key}.jpg' for key in POSES]
    for name in boards:
        with Image.open(result / name) as page:
            page.load()
            require(page.width >= 2000 and page.height >= 1500, name)
    report['output_sha256'] = {name: digest(result / name) for name in [*boards, 'legs.json']}
    encoded = json.dumps(report, indent=2, allow_nan=False)
    (result / 'boards.json').write_text(encoded + '\n')
    print(encoded)


if __name__ == '__main__':
    check(Path(sys.argv[1]))
