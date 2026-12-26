"""A thing that wakes up when the balloon comes close: art/toys/<name>.py -> public/models/toys/<name>.glb     build_toy.py cuckoo ...

The file makes every part that moves by itself with node(name, pivot, build, parent). build() uses the usual box, lathe and
loft calls in the toy's own space: the floor or wall it stands on is at 0, x is to the right of whoever looks at it, z comes
towards him. The pivot is the point the part turns around. What it does is written in public/js/toys/<name>.js."""

import sys, importlib
import numpy as np
import build_map as BM, elements as EL
from geo import PARTS

NODES = []


def node(name, pivot, build, parent=None, glow=False, shade=0.5):
    """glow: drawn as it is, without light, like a picture on a screen"""
    X, C = EL.soup(EL.take(build), k=0 if glow else shade, dist=0.45)
    NODES.append((name, np.array(pivot, float), X, C, parent, glow))


if __name__ == '__main__':
    sys.path.insert(0, str(BM.HERE.parent / 'toys'))
    sys.modules['build_toy'] = sys.modules['__main__']  # the files import node from here
    out = BM.MODELS / 'toys'
    out.mkdir(exist_ok=True)
    for key in sys.argv[1:]:
        NODES.clear()
        importlib.import_module(key).build()
        at = {n[0]: n[1] for n in NODES}
        rows = [(n, X - v, C, None, 1 if glow else 0, up, [round(float(x), 4) for x in v - (at[up] if up else 0)]) for n, v, X, C, up, glow in NODES]
        mats = [{'name': 'Toy', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.9}}, BM.MATS[1]]
        BM.glb(out / f'{key}.glb', rows, mats)
        print(key, 'triangles:', sum(len(X) // 3 for _, _, X, *_ in NODES))
