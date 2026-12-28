"""What a player can wear. Every part is a mesh of its own on the same skeleton, and fits together with all the others:
one of each group is shown, on top of the parts that are always there (Skin: head, neck, forearms and hands).

    Hair_curls  Hair_quiff  Hair_buzz  Hair_bald      Top_shirt  Top_tank      Legs_long  Legs_short      Feet_shoes  Feet_sandals

A new part: a function that fills a Geo, and a line in PARTS. Names are what the game asks for (public/js/player-anim.js)."""

import bpy, bmesh, math
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc
import model as m, hair
from model import Geo, tube, ico, SKIN, NAVY, CUFF, TRIM, WHITE, J, D0, SH, PHI

P8 = math.pi / 8
SOLE = '#7A4E33'
SOLE_TOP = '#A9774F'
SIDES = ((-1, 'R'), (1, 'L'))


# ---------- laying something on top of something else ----------
class Surface:
    """finds the point where a ray meets a part, and which bones that point follows"""

    def __init__(s, G):
        s.G = G
        s.tree = BVHTree.FromPolygons(G.v, G.f)

    def hit(s, origin, direction, off):
        d = Vector(direction).normalized()
        p, _, i, _ = s.tree.ray_cast(Vector(origin), d)
        if p is None:
            raise ValueError(f'nothing there: {tuple(origin)} {tuple(d)}')
        f = s.G.f[i]
        w = {}
        for k, x in zip(f, poly_3d_calc([s.G.v[j] for j in f], p)):
            for b, y in s.G.w[k].items():
                w[b] = w.get(b, 0) + x * y
        return p - d * off, {b: x for b, x in w.items() if x > 0.01}


def cloth(G, surf, rows, off, col, mat=1, grp='body', tuck=0.012, close=False):
    """rows of rays (origin, direction): a sheet that lies on the surface, with its edges folded down into it.
    close: the last row joins the first one again (a ring)"""
    bm = bmesh.new()
    W = {}
    C = {}

    def V(p, w):
        v = bm.verts.new(p)
        W[v] = w
        return v

    top, low = [], []
    for row in rows:
        a, b = [], []
        for o, d in row:
            p, w = surf.hit(o, d, off)
            a.append(V(p, w))
            b.append(V(p + Vector(d).normalized() * (off + tuck), w))
        top.append(a)
        low.append(b)
    n, k = len(rows), len(rows[0])
    for i in range(n if close else n - 1):
        j = (i + 1) % n
        for q in range(k - 1):
            C[bm.faces.new((top[i][q], top[i][q + 1], top[j][q + 1], top[j][q]))] = col
        for q in (0, k - 1):
            C[bm.faces.new((top[i][q], top[j][q], low[j][q], low[i][q]))] = col
    if not close:
        for i in (0, n - 1):
            for q in range(k - 1):
                C[bm.faces.new((top[i][q], top[i][q + 1], low[i][q + 1], low[i][q]))] = col
    G.add(bm, C, W, mat, grp)


# ---------- always there ----------
def skin(G):
    tube(G, [(0.075, 1.04, {'chest': 1}), (0.075, 1.165, {'head': 1})], SKIN, 6)
    tube(G, [(r, 1.10 + z, {'head': 1}) for r, z in m.HEAD], SKIN, 8, sy=0.94, phase=P8)
    for s in (-1, 1):
        ico(G, 0.05, SKIN, (s * 0.245, 0.01, 1.33), (0.5, 0.8, 1), {'head': 1})
    for s, n in SIDES:
        m.arm(G, s, n, upper=False)  # the upper arm belongs to the top: a sleeve covers most of it, or nothing does


# ---------- tops ----------
def tee(G):
    m.shirt(G)
    for s, n in SIDES:
        m.arm_tube(G, n, m.arm_rings(n)[:4], (True, False))


def bust(G):
    """bare shoulders and upper arms, one piece, a little slimmer than the shirt that usually covers them"""
    bm = bmesh.new()
    W = {}

    def V(p, w):
        v = bm.verts.new(p)
        W[v] = w
        return v

    R = [
        [(0, -0.150, 0.840), (0.116, -0.136, 0.840), (0.192, -0.060, 0.842), (0.192, 0.060, 0.842), (0.114, 0.134, 0.842), (0, 0.146, 0.842)],
        [(0, -0.142, 0.955), (0.106, -0.131, 0.955), (0.168, -0.082, 0.950), (0.168, 0.082, 0.950), (0.106, 0.132, 0.958), (0, 0.143, 0.960)],
        [(0, -0.100, 1.026), (0.076, -0.094, 1.030), (0.146, -0.046, 1.036), (0.146, 0.046, 1.036), (0.076, 0.096, 1.040), (0, 0.105, 1.038)],
        [(0, -0.064, 1.076), (0.046, -0.054, 1.080), (0.074, -0.022, 1.086), (0.074, 0.022, 1.086), (0.046, 0.054, 1.090), (0, 0.064, 1.090)],
    ]

    def wt(r, i, n):
        A, S = 'arm_' + n, 'shoulder_' + n
        side = i in (2, 3)
        if r == 0:
            return {'chest': 0.75, 'spine': 0.17, A: 0.08} if side else {'chest': 0.72, 'spine': 0.28}
        if r == 1:
            return {'chest': 0.52, S: 0.26, A: 0.22} if side else {'chest': 1}
        if r == 2:
            return {'chest': 0.22, S: 0.56, A: 0.22} if side else ({'chest': 0.8, S: 0.2} if i in (1, 4) else {'chest': 1})
        return {'chest': 1}

    rings = []
    for r, h in enumerate(R):
        rings.append([V(p, wt(r, i, 'L')) for i, p in enumerate(h)] + [V((-h[i][0], h[i][1], h[i][2]), wt(r, i, 'R')) for i in (4, 3, 2, 1)])
    for r in range(3):
        for i in range(10):
            if r < 2 and i in (2, 7):
                continue  # where the arms start
            j = (i + 1) % 10
            bm.faces.new((rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i]))
    bm.faces.new(rings[3])
    for s, n in SIDES:
        a, b = {'L': (2, 3), 'R': (8, 7)}[n]
        prev = [rings[2][a], rings[2][b], rings[1][b], rings[0][b], rings[0][a], rings[1][a]]
        d = D0[n]
        u = Vector((s * math.cos(PHI), 0, math.sin(PHI)))
        for rad, dist, w, twist in [
            (0.070, 0.042, {'arm_' + n: 0.78, 'shoulder_' + n: 0.22}, -30),
            (0.064, 0.100, {'arm_' + n: 1}, -15),
        ] + [(*r, 0) for r in m.arm_rings(n)[1:4]]:
            c = SH[n] + d * dist
            ring = [V(c + u * (rad * math.cos(math.radians(t + twist))) + Vector((0, rad * math.sin(math.radians(t + twist)), 0)), w) for t in range(0, 360, 60)]
            for i in range(6):
                j = (i + 1) % 6
                bm.faces.new((prev[i], prev[j], ring[j], ring[i]))
            prev = ring
    b = len(G.v)
    G.add(bm, SKIN, W, 1, 'body')
    for i in range(b, len(G.v)):
        if sum(x for k, x in G.w[i].items() if k.startswith(('arm_', 'fore_'))) > 0.5:
            G.grp[i] = 'arm'


def tank(G):
    """a loose tank top: wide armholes, a round neck and two straps over the shoulders"""
    B = Geo()
    bust(B)
    bust(G)
    S = Surface(B)
    bm = bmesh.new()
    W = {}
    C = {}

    def V(p, w):
        v = bm.verts.new(p)
        W[v] = w
        return v

    H = {'hips': 0.7, 'spine': 0.3}
    M = {'spine': 0.85, 'hips': 0.15}
    U = {'chest': 0.72, 'spine': 0.28}
    X = {'chest': 1}
    # left half: front centre, front, side-front, side-back, back, back centre; the top edge has two more, where the straps start
    low = [
        ([(0, -0.152, 0.606), (0.118, -0.138, 0.608), (0.203, -0.060, 0.616), (0.203, 0.060, 0.618), (0.118, 0.138, 0.612), (0, 0.150, 0.610)], H),
        ([(0, -0.168, 0.722), (0.128, -0.151, 0.722), (0.218, -0.064, 0.725), (0.218, 0.064, 0.728), (0.128, 0.147, 0.730), (0, 0.158, 0.730)], M),
        ([(0, -0.163, 0.840), (0.126, -0.148, 0.840), (0.206, -0.065, 0.842), (0.206, 0.065, 0.842), (0.124, 0.146, 0.842), (0, 0.157, 0.842)], U),
    ]
    edge = [(0, -0.152, 0.948), (0.046, -0.147, 0.974), (0.118, -0.132, 0.982), (0.187, -0.070, 0.892), (0.187, 0.070, 0.892), (0.118, 0.136, 0.990), (0.046, 0.147, 0.992), (0, 0.150, 0.978)]
    mirror = lambda L: [(-x, y, z) for x, y, z in L[-2:0:-1]]
    rings = [[V(p, w) for p in L + mirror(L)] for L, w in low]
    side = lambda p: {'chest': 0.9, 'arm_L' if p[0] > 0 else 'arm_R': 0.1} if abs(p[0]) > 0.15 else X
    E = [V(p, side(p)) for p in edge + mirror(edge)]
    inner = [V((p[0] * 0.92, p[1] * 0.90, p[2] - 0.006), side(p)) for p in edge + mirror(edge)]
    for a, b in zip(rings, rings[1:]):
        for i in range(10):
            j = (i + 1) % 10
            C[bm.faces.new((a[i], a[j], b[j], b[i]))] = 1.0
    r = rings[2]
    n = len(E)
    at = {0: 0, 1: 1, 2: 1, 3: 2, 4: 3, 5: 4, 6: 4, 7: 5}  # which point of the ring below belongs to each point of the edge
    for i in range(n):
        j = (i + 1) % n
        lo = lambda k: r[at[k]] if k <= 7 else r[(10 - at[14 - k]) % 10]
        a, b = lo(i), lo(j)
        f = (a, b, E[j], E[i]) if a is not b else (a, E[j], E[i])
        C[bm.faces.new(f)] = 1.0
        C[bm.faces.new((E[i], E[j], inner[j], inner[i]))] = 0.55  # the hem, folded in
    C[bm.faces.new(rings[0][::-1])] = 0.45
    G.add(bm, C, W, 0, 'body')
    axis = Vector((0, 0, 0.93))
    for s in (-1, 1):
        rows = []
        for k in range(9):
            t = math.radians(17 + (163 - 17) * k / 8)
            d = Vector((0, -math.cos(t), math.sin(t)))
            rows.append([(axis + Vector((s * x, 0, 0)) + d * 0.5, -d) for x in (0.045, 0.080, 0.115)])
        cloth(G, S, rows, 0.009, 1.0, 0)


# ---------- trousers ----------
def seat(G):
    tube(G, [(0.165, 0.475, {'hips': 1}), (0.212, 0.55, {'hips': 1}), (0.186, 0.645, {'hips': 1})], NAVY, 8, sy=0.78, phase=P8)


def long_legs(G):
    for s, n in SIDES:
        L, S = 'leg_' + n, 'shin_' + n
        rows = [
            (0.098, 0.575, {L: 0.6, 'hips': 0.4}),
            (0.1, 0.50, {L: 1}),
            (0.095, 0.375, {L: 1}),
            (0.094, 0.322, {L: 0.75, S: 0.25}),
            (0.092, 0.278, {L: 0.25, S: 0.75}),
            (0.088, 0.22, {S: 1}),
            (0.083, 0.098, {S: 1}),
        ]
        tube(G, rows, NAVY, 6, (s * 0.11, 0), phase=math.pi / 6)
        hem = [(0.086, 0.152, {S: 1}), (0.0995, 0.139, {S: 1}), (0.1005, 0.090, {S: 1}), (0.080, 0.086, {S: 1})]
        tube(G, hem, CUFF, 6, (s * 0.11, 0.0195), sx=0.90)  # rolled-up hem: closes the top of the shoe
    seat(G)


def short_legs(G):
    for s, n in SIDES:
        L, S = 'leg_' + n, 'shin_' + n
        c = (s * 0.11, 0)
        bare = [
            (0.064, 0.44, {L: 1}),
            (0.067, 0.375, {L: 1}),
            (0.067, 0.325, {L: 0.75, S: 0.25}),
            (0.0655, 0.280, {L: 0.25, S: 0.75}),
            (0.067, 0.235, {S: 1}),
            (0.056, 0.160, {S: 1}),
            (0.047, 0.105, {S: 1}),
        ]
        tube(G, bare, SKIN, 6, c, phase=math.pi / 6)
        tube(G, [(0.098, 0.575, {L: 0.6, 'hips': 0.4}), (0.104, 0.50, {L: 1}), (0.110, 0.402, {L: 1})], NAVY, 6, c, phase=math.pi / 6, caps=(True, False))
        hem = [(0.110, 0.402, {L: 1}), (0.1145, 0.396, {L: 1}), (0.1165, 0.352, {L: 1}), (0.098, 0.350, {L: 1}), (0.074, 0.372, {L: 1})]
        tube(G, hem, CUFF, 6, c, phase=math.pi / 6, caps=(False, False))
    seat(G)


# ---------- shoes ----------
def shoes(G):
    for s, n in SIDES:
        m.shoe(G, s, n)
        S, F = 'shin_' + n, 'foot_' + n
        sock = [(0.050, 0.112, {F: 1}), (0.058, 0.128, {F: 0.6, S: 0.4}), (0.060, 0.182, {S: 1}), (0.050, 0.186, {S: 1})]
        tube(G, sock, WHITE, 6, (s * 0.11, 0), phase=math.pi / 6)  # only seen with short trousers


FOOT = [  # y, outer/inner half width at the sole, height, outer/inner half width at the top
    (0.092, 0.026, 0.026, 0.086, 0.016, 0.016),
    (0.066, 0.043, 0.041, 0.122, 0.034, 0.034),
    (0.012, 0.045, 0.040, 0.140, 0.040, 0.038),
    (-0.046, 0.052, 0.040, 0.104, 0.030, 0.032),
    (-0.104, 0.064, 0.056, 0.074, 0.036, 0.044),
    (-0.142, 0.062, 0.060, 0.061, 0.040, 0.046),
]
SOLE_H = 0.024


def sandals(G):
    for s, n in SIDES:
        F, T = 'foot_' + n, 'toe_' + n
        cx = s * 0.11
        wt = lambda y: {F: 1} if y > -0.08 else ({F: 0.5, T: 0.5} if y > -0.12 else {T: 1})
        # the foot
        foot = Geo()
        bm = bmesh.new()
        W = {}
        R = []
        for y, wo, wi, h, to, ti in FOOT:
            z0 = SOLE_H - 0.004
            zm = z0 + (h - z0) * 0.5
            L = []
            for x, z in ((wo * 0.90, z0), (wo, zm), (to, h), (-ti, h), (-wi, zm), (-wi * 0.90, z0)):
                v = bm.verts.new((cx + s * x, y, z))
                W[v] = wt(y)
                L.append(v)
            R.append(L)
        for a, b in zip(R, R[1:]):
            for i in range(6):
                j = (i + 1) % 6
                bm.faces.new((a[i], a[j], b[j], b[i]))
        bm.faces.new(R[0][::-1])
        bm.faces.new(R[-1])
        foot.add(bm, SKIN, W)
        # toes: a big one on the inside, three that get smaller
        for x, y, r, k in ((-0.036, -0.158, 0.0225, 1.35), (-0.003, -0.160, 0.0185, 1.2), (0.026, -0.152, 0.0175, 1.15), (0.050, -0.140, 0.0160, 1.1)):
            ico(foot, r, SKIN, (cx + s * x, y, SOLE_H + r * 0.72), (1, k, 0.95), {T: 1})
        b = len(G.v)
        G.v += foot.v
        G.w += foot.w
        G.grp += foot.grp
        G.f += [[b + i for i in f] for f in foot.f]
        G.fc += foot.fc
        G.fm += foot.fm
        # the sole
        out = [(0.106, 0.026, 0.026), (0.080, 0.052, 0.050), (0.010, 0.056, 0.050), (-0.052, 0.064, 0.052), (-0.112, 0.078, 0.068), (-0.160, 0.070, 0.070), (-0.192, 0.040, 0.048)]
        bm = bmesh.new()
        W = {}
        C = {}
        R = []
        for y, wo, wi in out:
            L = []
            for x, z in ((wo * 0.93, 0.0), (wo, 0.008), (wo, SOLE_H - 0.004), (wo * 0.94, SOLE_H), (-wi * 0.94, SOLE_H), (-wi, SOLE_H - 0.004), (-wi, 0.008), (-wi * 0.93, 0.0)):
                v = bm.verts.new((cx + s * x, y, z + (0.004 if y in (out[0][0], out[-1][0]) and z < 0.02 else 0)))
                W[v] = wt(y)
                L.append(v)
            R.append(L)
        for a, b in zip(R, R[1:]):
            for i in range(8):
                j = (i + 1) % 8
                C[bm.faces.new((a[i], a[j], b[j], b[i]))] = SOLE_TOP if i in (2, 3, 4) else SOLE
        for L in (R[0], R[-1]):
            C[bm.faces.new(L)] = SOLE
        G.add(bm, C, W)
        # the straps, laid over the foot in the colour of the shirt
        S = Surface(foot)
        for y0, y1, lean in ((-0.082, -0.116, 0.0), (-0.022, -0.052, 0.0)):
            rows = []
            for k in range(8):
                t = math.radians(-4 + 188 * k / 7)
                d = Vector((math.cos(t), 0, math.sin(t)))
                rows.append([(Vector((cx, y, SOLE_H + 0.014)) + d * 0.3, -d) for y in (y0, y1)])
            cloth(G, S, rows, 0.007, TRIM)
        # and once around the ankle
        rows = []
        for k in range(12):
            t = 2 * math.pi * k / 12
            d = Vector((math.cos(t), math.sin(t), 0))
            rows.append([(Vector((cx, 0.012, z + 0.016 * math.sin(t))) + d * 0.3, -d) for z in (0.084, 0.106)])
        cloth(G, S, rows, 0.005, TRIM, close=True)


# ---------- the shape of the head, for hair that lies close to it ----------
def skull(G, col=SKIN):
    """rounds off the flat top of the head"""
    rings = [(0.2265, 0.374), (0.196, 0.428), (0.138, 0.472), (0.066, 0.493), (0, 0.496)]
    tube(G, [(r, 1.10 + z, {'head': 1}) for r, z in rings], col, 8, sy=0.94, phase=P8, caps=(False, False))


def bald(G):
    skull(G)


def scalp():
    head = Geo()
    tube(head, [(r, 1.10 + z, {'head': 1}) for r, z in m.HEAD], SKIN, 8, sy=0.94, phase=P8)
    skull(head)
    return Surface(head)


def buzz():
    """cropped short: a thin even layer with a clean hairline, lighter at the edge"""
    H = hair.Hair()
    S = scalp()
    line = hair.table([(0, 27), (33, 27), (45, 23), (52, 6), (66, 4), (74, 14), (99, 15), (107, -14), (150, -25), (180, -26)])
    lying(H, S, line, lambda el: 0.013 + 0.004 * max(0, math.sin(math.radians(el))), 0.96)
    return H


def lying(H, S, line, off, tone, cols=32, levels=(-18, -6, 6, 18, 30, 42, 56, 72)):
    """hair that lies on the head: line is the hairline by angle from the front, off the thickness by height"""
    c = Vector((0, 0, 1.335))
    bm = bmesh.new()
    W = {}
    T = []

    def V(az, el, o, t):
        a, e = math.radians(az), math.radians(el)
        d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
        v = bm.verts.new(S.hit(c + d * 0.6, -d, o)[0])
        W[v] = {'head': 1}
        T.append(t)
        return v

    az = [360 * i / cols for i in range(cols)]
    R = [[V(a, line(a), -0.004, tone * 0.8) for a in az], [V(a, line(a) + 1.5, off(line(a)), tone) for a in az]]  # the edge turns in, so nobody looks under it
    low = [line(a) + 1.5 for a in az]
    for lv in levels:
        R.append([V(a, lv, off(lv), tone) if lv > low[i] + 3 else R[-1][i] for i, a in enumerate(az)])
    top = V(0, 90, off(90), tone)
    for a, b in zip(R, R[1:]):
        for i in range(cols):
            j = (i + 1) % cols
            f = []
            for v in (a[i], a[j], b[j], b[i]):
                if v not in f:
                    f.append(v)
            if len(f) > 2:
                bm.faces.new(f)
    for i in range(cols):
        bm.faces.new((R[-1][i], R[-1][(i + 1) % cols], top))
    H.add(bm, 1.0, W, 2, 'hair')
    H.tone += T


def quiff():
    """the first haircut: smooth, with a fringe that sweeps up over the forehead and bounces"""
    H = hair.Hair()
    line = hair.table([(0, 31), (38, 31), (50, 27), (60, 8), (100, 6), (116, -2), (180, -4)])
    lying(H, scalp(), line, lambda el: 0.022 + 0.030 * hair.smooth(el, 10, 80), 0.95, cols=16, levels=(6, 20, 36, 54, 72))
    n = len(H.v)
    for r, p, k, w in (
        (0.120, (0.050, -0.158, 1.588), (1.40, 0.95, 0.78), 0.65),
        (0.092, (-0.088, -0.170, 1.545), (1.30, 0.85, 0.80), 0.40),
        (0.070, (0.166, -0.130, 1.540), (1.05, 1.00, 0.80), 0.35),
    ):
        ico(H, r, 1.0, p, k, {'head': 1 - w, 'hair': w}, 'hair', 2)
    H.tone += [1.0] * (len(H.v) - n)
    return H


def part(fn):
    G = Geo()
    fn(G)
    return G


PARTS = {
    'Skin': lambda: part(skin),
    'Top_shirt': lambda: part(tee),
    'Top_tank': lambda: part(tank),
    'Legs_long': lambda: part(long_legs),
    'Legs_short': lambda: part(short_legs),
    'Feet_shoes': lambda: part(shoes),
    'Feet_sandals': lambda: part(sandals),
    'Hair_curls': hair.full,
    'Hair_quiff': quiff,
    'Hair_buzz': buzz,
    'Hair_bald': lambda: part(bald),
}
# what is around a part when its soft shadows are baked: what most people wear with it
AROUND = {
    'Skin': ('Top_shirt',),
    'Top_shirt': ('Skin', 'Legs_long'),
    'Top_tank': ('Skin', 'Legs_long'),
    'Legs_long': ('Top_shirt', 'Feet_shoes'),
    'Legs_short': ('Top_shirt', 'Feet_sandals'),
    'Feet_shoes': ('Legs_long',),
    'Feet_sandals': (),
}
