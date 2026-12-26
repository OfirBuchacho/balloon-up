"""Low-poly part builder in game coordinates (x right, y up, z towards the front wall). Each part keeps its own frame, so its lightmap islands stay straight."""

import bpy, math, random
from mathutils import Vector, Matrix


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)


PARTS = []
TAG = ['']


class Part:
    def __init__(s, name, grp, V, F, C, M=None, dens=1.0, uv=None, bake=True, two=False):
        s.name = name
        s.grp = grp
        s.V = [Vector(v) for v in V]
        s.F = [list(f) for f in F]
        s.C = C if isinstance(C, list) else [C] * len(F)
        s.M = M or Matrix()
        s.dens = dens
        s.uv = uv
        s.bake = bake
        s.two = two
        s.tag = TAG[0]
        PARTS.append(s)


def T(x, y, z, yaw=0, pitch=0, roll=0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Y') @ Matrix.Rotation(pitch, 4, 'X') @ Matrix.Rotation(roll, 4, 'Z')


def orient(V, F, c=None):
    c = c or sum((Vector(v) for v in V), Vector()) / len(V)
    out = []
    for f in F:
        a, b, d = Vector(V[f[0]]), Vector(V[f[1]]), Vector(V[f[2]])
        n = (b - a).cross(d - a)
        m = sum((Vector(V[i]) for i in f), Vector()) / len(f)
        out.append(f if n.dot(m - c) > 0 else f[::-1])
    return out


def cbox(w, h, d, b, taper=(1, 1), lean=0):
    """box with one-segment bevels; b may be (bx,by,bz). Local origin: centre of the base"""
    bx, by, bz = (b, b, b) if not isinstance(b, tuple) else b
    bx = min(bx, w * 0.45)
    by = min(by, h * 0.45)
    bz = min(bz, d * 0.45)
    hx, hy, hz = w / 2, h / 2, d / 2
    V = []
    id = {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                for a, p in (
                    ('x', (sx * hx, sy * (hy - by), sz * (hz - bz))),
                    ('y', (sx * (hx - bx), sy * hy, sz * (hz - bz))),
                    ('z', (sx * (hx - bx), sy * (hy - by), sz * hz)),
                ):
                    t = (p[1] + hy) / h
                    id[(a, sx, sy, sz)] = len(V)
                    V.append((p[0] * (1 + (taper[0] - 1) * t), p[1] + hy, p[2] * (1 + (taper[1] - 1) * t) + lean * t))
    F = []
    g = lambda a, x, y, z: id[(a, x, y, z)]
    for s in (-1, 1):
        F.append([g('x', s, -1, -1), g('x', s, 1, -1), g('x', s, 1, 1), g('x', s, -1, 1)])
        F.append([g('y', -1, s, -1), g('y', 1, s, -1), g('y', 1, s, 1), g('y', -1, s, 1)])
        F.append([g('z', -1, -1, s), g('z', 1, -1, s), g('z', 1, 1, s), g('z', -1, 1, s)])
    if max(bx, by, bz) > 1e-4:
        for s in (-1, 1):
            for t in (-1, 1):
                F.append([g('x', s, t, -1), g('x', s, t, 1), g('y', s, t, 1), g('y', s, t, -1)])
                F.append([g('x', s, -1, t), g('x', s, 1, t), g('z', s, 1, t), g('z', s, -1, t)])
                F.append([g('y', -1, s, t), g('y', 1, s, t), g('z', 1, s, t), g('z', -1, s, t)])
        for x in (-1, 1):
            for y in (-1, 1):
                for z in (-1, 1):
                    F.append([g('x', x, y, z), g('y', x, y, z), g('z', x, y, z)])
    return V, orient(V, F)


def box(name, grp, x, y, z, w, h, d, col, b=0.06, yaw=0, pitch=0, roll=0, M=None, taper=(1, 1), lean=0, **k):
    """same signature as the game's addBox: x,z centre, y bottom"""
    V, F = cbox(w, h, d, b, taper, lean)
    L = T(x, y, z, yaw, pitch, roll)
    return Part(name, grp, V, F, col, (M @ L) if M else L, **k)


def lathe(name, grp, x, y, z, prof, col, seg=8, phase=None, M=None, axis='y', sx=1, sz=1, caps=(True, True), inside=False, colf=None, **k):
    """profile [(radius,height)]"""
    ph = math.pi / seg if phase is None else phase
    V = []
    R = []
    for r, h in prof:
        if r < 1e-4:
            R.append([len(V)])
            V.append((0, h, 0))
        else:
            R.append([len(V) + i for i in range(seg)])
            V += [(r * sx * math.cos(ph + 2 * math.pi * i / seg), h, -r * sz * math.sin(ph + 2 * math.pi * i / seg)) for i in range(seg)]
    F = []
    C = []
    for q, (a, b) in enumerate(zip(R, R[1:])):
        for i in range(seg):
            j = (i + 1) % seg
            f = [a[i], a[j], b[0]] if len(b) == 1 else ([a[0], b[j], b[i]] if len(a) == 1 else [a[i], a[j], b[j], b[i]])
            F.append(f)
            C.append(colf(q, i) if colf else col)
    if caps[0] and len(R[0]) > 1:
        F.append(R[0][::-1])
        C.append(colf(-1, 0) if colf else col)
    if caps[1] and len(R[-1]) > 1:
        F.append(R[-1])
        C.append(colf(len(R), 0) if colf else col)
    if inside:
        F = [f[::-1] for f in F]
    L = T(x, y, z)
    if axis == 'z':
        L = L @ Matrix.Rotation(math.pi / 2, 4, 'X')
    if axis == 'x':
        L = L @ Matrix.Rotation(-math.pi / 2, 4, 'Z')
    return Part(name, grp, V, F, C, (M @ L) if M else L, **k)


def loft(name, grp, rings, col, seg=10, colf=None, M=None, phase=None, **k):
    """a soft body: oval rings (x, y, z, half width, half height) along z, back to front. A ring of size 0 closes the end;
    colf(ring, side) can colour single faces, side 0 is on the right and they go on upwards"""
    ph = math.pi / seg if phase is None else phase
    V, R = [], []
    for x, y, z, rx, ry in rings:
        if max(rx, ry) < 1e-4:
            R.append([len(V)])
            V.append((x, y, z))
        else:
            R.append([len(V) + i for i in range(seg)])
            V += [(x + rx * math.cos(ph + 2 * math.pi * i / seg), y + ry * math.sin(ph + 2 * math.pi * i / seg), z) for i in range(seg)]
    F, C = [], []
    for q, (a, b) in enumerate(zip(R, R[1:])):
        for i in range(seg):
            j = (i + 1) % seg
            F.append([a[i], a[j], b[0]] if len(b) == 1 else [a[0], b[j], b[i]] if len(a) == 1 else [a[i], a[j], b[j], b[i]])
            C.append(colf(q, i) if colf else col)
    if len(R[0]) > 1:
        F.append(R[0][::-1])
        C.append(colf(0, 0) if colf else col)
    if len(R[-1]) > 1:
        F.append(R[-1])
        C.append(colf(len(R) - 2, 0) if colf else col)
    return Part(name, grp, V, F, C, M, **k)


def flat(name, grp, pts, col, n, M=None, **k):
    """a flat polygon facing n"""
    P = [Vector(p) for p in pts]
    q = (P[1] - P[0]).cross(P[2] - P[0])
    f = list(range(len(P)))
    return Part(name, grp, P, [f if q.dot(Vector(n)) > 0 else f[::-1]], col, M, **k)
