"""The balloon, the same on every map: public/models/elements.glb     elements.py
Vertex colours with a soft contact shading, no texture. New things that appear on several maps belong here too."""

from geo import *
from mathutils.bvhtree import BVHTree
import numpy as np, build_map as BM

pi = math.pi
g = lambda v: '#%02x%02x%02x' % ((round(255 * v),) * 3)


def take(fn):
    PARTS.clear()
    fn()
    return list(PARTS)


def soup(P, k=0.55, dist=0.5, n=72, only=None):
    V = []
    F = []
    own = []
    for q in P:
        b = len(V)
        V += [q.M @ v for v in q.V]
        F += [[b + i for i in f] for f in q.F]
        own += [(q, c) for c in q.C]
    T_ = BVHTree.FromPolygons(V, F)
    D = BM.dirs(n)
    X = []
    C = []
    for f, (q, c) in zip(F, own):
        if only and q.name not in only:
            continue
        Q = [V[i] for i in f]
        nn = sum(((Q[i] - Q[0]).cross(Q[i + 1] - Q[0]) for i in range(1, len(Q) - 1)), Vector()).normalized()
        r = Vector((0, 0, 1)).rotation_difference(nn)
        ctr = sum(Q, Vector()) / len(Q)
        a = []
        for v in Q:
            hit = tot = 0
            o = v.lerp(ctr, 0.06) + nn * 0.004
            for d in D:
                h = T_.ray_cast(o, r @ d, dist)
                tot += d.z
                hit += d.z * (1 - h[3] / dist * 0.7) if h[0] is not None else 0
            a.append(1 - k * hit / tot)
        col = lin(c)
        for t in BM.tri(Q):
            for i in t:
                X.append(Q[i][:])
                C.append([min(1, x * a[i] * (getattr(q, 'tone', lambda p: 1)(Q[i]))) for x in col])
    return np.array(X, np.float32), np.array(C, np.float32)


def balloon():
    prof = [
        (0, -0.585),
        (0.055, -0.555),
        (0.135, -0.525),
        (0.262, -0.445),
        (0.388, -0.325),
        (0.470, -0.175),
        (0.500, 0),
        (0.468, 0.195),
        (0.372, 0.375),
        (0.215, 0.500),
        (0, 0.560),
    ]
    lathe('body', 'x', 0, 0, 0, prof, g(1), 16, phase=pi / 16)
    PARTS[-1].tone = lambda p: 0.80 + 0.20 * min(1, max(0, (p.y + 0.56) / 0.62))
    lathe('knot', 'x', 0, 0, 0, [(0.030, -0.560), (0.034, -0.590), (0.088, -0.655), (0.050, -0.648), (0, -0.610)], g(0.90), 8, caps=(True, False))


if __name__ == '__main__':
    X, C = soup(take(balloon), k=0.35, dist=0.3)
    BM.glb(
        BM.MODELS / 'elements.glb',
        [('Balloon', X, C, None, 0)],
        [{'name': 'Balloon', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.38}}],
    )
    b = X[X[:, 1] > -0.56]
    el = np.sqrt(b[:, 0] ** 2 + b[:, 2] ** 2 + (b[:, 1] / 1.12) ** 2)
    print('radius against the physics ellipsoid: %.3f to %.3f, top %.3f, knot %.3f' % (el.min(), el.max(), X[:, 1].max(), X[:, 1].min()))
