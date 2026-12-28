"""Curly hair: every curl is a small rolled ring with a dimple, set on the scalp. full() is the one the game uses; the other
two cuts are here for later characters. The straight and the cropped hair are in looks.py."""

import math, random, bpy, bmesh
from mathutils import Vector, Matrix
from model import Geo

C0 = Vector((0, 0.010, 1.340))
RAD = Vector((0.262, 0.250, 0.268))


def surf(az, el, off=0):
    """az 0 = front, + = its left; el 90 = top -> point and outward normal"""
    a, e = math.radians(az), math.radians(el)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    p = C0 + Vector((d.x * (RAD.x + off), d.y * (RAD.y + off), d.z * (RAD.z + off)))
    n = Vector((d.x / RAD.x, d.y / RAD.y, d.z / RAD.z)).normalized()
    return p, n


def angdiff(a, b):
    return abs((a - b + 180) % 360 - 180)


class Hair(Geo):
    def __init__(s):
        super().__init__()
        s.tone = []

    def curl(s, p, n, r, rnd, w, flat=1.0, down=0.0, sides=6, shade=1.0, edge=True):
        """p centre on the scalp, n outward, r radius, down = how much it droops, edge = also close the underside (only where it shows)"""
        n = (n + Vector((0, 0, -down))).normalized()
        t = n.cross(Vector((0, 0, 1)) if abs(n.z) < 0.95 else Vector((0, 1, 0))).normalized()
        b = n.cross(t)
        a0 = rnd.uniform(0, 6.283)
        bm = bmesh.new()
        W = {}
        T = []
        sg = rnd.choice((-1, 1))
        k = rnd.uniform(0.92, 1.08)

        def ring(rr, h, wob, tone):
            L = []
            for i in range(sides):
                a = a0 + sg * 2 * math.pi * i / sides
                q = rr * (1 + rnd.uniform(-0.045, 0.045))
                hh = h + wob * (i / sides - 0.5)
                v = bm.verts.new(p + (t * math.cos(a) * k + b * math.sin(a) / k) * (q * r) + n * (hh * r * flat))
                W[v] = w
                T.append(tone * shade)
                L.append(v)
            return L

        A = ring(0.74, -0.42, 0, 0.60) if edge else None
        B = ring(1.0, 0.16, 0.08, 0.90)
        D = ring(0.58, 0.72, 0.38, 1.0)  # the rising rim gives it a spiral
        c = bm.verts.new(p + (t * math.cos(a0) + b * math.sin(a0)) * (0.10 * r) + n * (0.30 * r * flat))
        W[c] = w
        T.append(0.50 * shade)
        for X, Y in (((A, B), (B, D)) if edge else ((B, D),)):
            for i in range(sides):
                j = (i + 1) % sides
                bm.faces.new((X[i], X[j], Y[j], Y[i]) if sg > 0 else (X[j], X[i], Y[i], Y[j]))
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((D[i], D[j], c) if sg > 0 else (D[j], D[i], c))
        m = len(s.v)
        s.add(bm, 1.0, W, 2, 'hair', recalc=False)
        s.tone += T
        return m

    def cap(s, line, off, tone=0.55, cols=16, rows=5):
        """closed surface under the curls (off: thickness by height), so no gap ever shows skin or sky"""
        bm = bmesh.new()
        W = {}
        R = []
        for row in range(rows):
            L = []
            for i in range(cols):
                az = 360 * i / cols
                e0 = line(az)
                el = e0 + (80 - e0) * (row / (rows - 1)) ** 0.9
                p, _ = surf(az, el, off(el))
                v = bm.verts.new(p)
                W[v] = {'head': 1}
                L.append(v)
            R.append(L)
        for a, b in zip(R, R[1:]):
            for i in range(cols):
                j = (i + 1) % cols
                bm.faces.new((a[i], a[j], b[j], b[i]))
        bm.faces.new(R[-1])
        n = len(bm.verts)
        s.add(bm, 1.0, W, 2, 'hair')
        s.tone += [tone] * n


def rim(rnd, line, size, step=1.30, skip=None):
    """an even row of curls along the hairline"""
    P = []
    az = -180.0
    while az < 179:
        el = line(az)
        w = math.degrees(size(az, el) / 0.26) * step / max(0.35, math.cos(math.radians(el)))
        if not (skip and skip(az)):
            P.append((az + rnd.uniform(-2, 2), el + rnd.uniform(-1.5, 1.5)))
        az += w
    return P


def spread(rnd, line, gap, tries=6000, emax=90, start=()):
    """evenly scattered points over the scalp (angular gap in degrees, may vary with position)"""
    P = []
    for az, el in start:
        P.append(
            (
                az,
                el,
                Vector(
                    (
                        math.sin(math.radians(az)) * math.cos(math.radians(el)),
                        -math.cos(math.radians(az)) * math.cos(math.radians(el)),
                        math.sin(math.radians(el)),
                    )
                ),
                gap(az, el),
            )
        )
    for _ in range(tries):
        z = rnd.uniform(math.sin(math.radians(-45)), 1)
        el = math.degrees(math.asin(z))
        az = rnd.uniform(-180, 180)
        if el < line(az) or el > emax:
            continue
        d = Vector((math.sin(math.radians(az)) * math.cos(math.radians(el)), -math.cos(math.radians(az)) * math.cos(math.radians(el)), z))
        g = gap(az, el)
        if all(d.angle(q[2]) > math.radians((g + q[3]) / 2) for q in P):
            P.append((az, el, d, g))
    return P


def bounce(p, lo=1.38, hi=1.66, top=0.75):
    w = max(0, min(1, (p.z - lo) / (hi - lo))) * top
    return {'head': 1 - w, 'hair': w} if w > 0.01 else {'head': 1}


def smooth(x, a, b):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def table(keys):
    """hairline height by angle from the front (symmetric)"""

    def f(az):
        a = angdiff(az, 0)
        for (x0, y0), (x1, y1) in zip(keys, keys[1:]):
            if x0 <= a <= x1:
                return y0 + (y1 - y0) * (a - x0) / (x1 - x0)
        return keys[-1][1]

    return f


def short():
    """faded sides, curls on top"""
    H = Hair()
    r = random.Random(8)
    H.cap(
        table([(0, 30), (45, 30), (60, 9), (75, 2), (83, 13), (97, 13), (105, -2), (135, -17), (180, -20)]),
        lambda el: 0.013 + 0.018 * smooth(el, 22, 55),
        tone=0.80,
        cols=24,
        rows=4,
    )
    line = table([(0, 33), (60, 31), (110, 27), (180, 25)])
    size = lambda az, el: 0.056 + 0.010 * smooth(el, 25, 60)
    gap = lambda a, e: math.degrees(size(a, e) / 0.27) * 1.26
    for az, el, d, g in spread(r, lambda a: line(a) + 6, gap, start=rim(r, line, size, 1.24, lambda a: abs(a) < 50)):
        R = size(az, el) * r.uniform(0.93, 1.08)
        p, n = surf(az, el, 0.016 + 0.016 * smooth(el, 25, 65))
        H.curl(p, n, R, r, bounce(p, 1.44, 1.68), shade=r.uniform(0.82, 1.0), edge=el < line(az) + 10)
    for az, el, R in ((-46, 30, 0.048), (-28, 29, 0.054), (-9, 27, 0.056), (11, 30, 0.053), (30, 28, 0.054), (47, 31, 0.047)):
        p, n = surf(az, el, 0.032)
        H.curl(p, n, R, r, bounce(p, 1.38, 1.6), down=0.5, shade=r.uniform(0.88, 1.0))
    return H


def full():
    """a round mop, over the ears"""
    H = Hair()
    r = random.Random(5)
    line = table([(0, 25), (45, 24), (75, 4), (100, -2), (130, -18), (180, -24)])
    th = lambda el: 0.014 + 0.026 * smooth(el, 0, 60)
    H.cap(table([(0, 22), (45, 22), (75, 5), (100, 0), (130, -18), (180, -26)]), lambda el: th(el) + 0.008)      # as far as the front curls, or skin shows between them
    size = lambda az, el: 0.066 + 0.012 * smooth(el, 0, 50)
    gap = lambda a, e: math.degrees(size(a, e) / 0.28) * 1.27
    for az, el, d, g in spread(r, lambda a: line(a) + 8, gap, start=rim(r, line, size, 1.22, lambda a: abs(a) < 52)):
        R = size(az, el) * r.uniform(0.93, 1.08)
        p, n = surf(az, el, th(el) + 0.006)
        H.curl(p, n, R, r, bounce(p, 1.36, 1.72, 0.85), shade=r.uniform(0.80, 1.0), edge=el < line(az) + 12)
    for az, el, R, o in (
        (-48, 21, 0.060, 0.034),
        (-28, 23, 0.064, 0.046),
        (-7, 20, 0.066, 0.050),
        (15, 24, 0.062, 0.048),
        (34, 20, 0.062, 0.042),
        (51, 20, 0.056, 0.032),
    ):
        p, n = surf(az, el, o)
        H.curl(p, n, R, r, bounce(p, 1.32, 1.62), down=0.55, shade=r.uniform(0.88, 1.0))
    return H


def long():
    """one mass from the crown to the shoulders"""
    H = Hair()
    r = random.Random(3)
    line = table([(0, 27), (48, 24), (74, 6), (180, -4)])
    th = lambda el: 0.012 + 0.022 * smooth(el, 0, 60)
    H.cap(table([(0, 31), (48, 29), (74, 6), (100, -8), (180, -14)]), th)
    size = lambda az, el: 0.066 + 0.010 * smooth(el, 0, 50)
    gap = lambda a, e: math.degrees(size(a, e) / 0.28) * 1.28
    for az, el, d, g in spread(r, lambda a: line(a) + 4, gap):
        R = size(az, el) * r.uniform(0.93, 1.08)
        p, n = surf(az, el, th(el) + 0.006)
        H.curl(p, n, R, r, bounce(p, 1.36, 1.72, 0.8), shade=r.uniform(0.80, 1.0), edge=el < line(az) + 8 and angdiff(az, 0) < 80)
    for az, el, R, o in ((-45, 21, 0.056, 0.030), (-26, 25, 0.062, 0.042), (-6, 27, 0.060, 0.044), (26, 25, 0.062, 0.042), (45, 21, 0.056, 0.030)):
        p, n = surf(az, el, o)
        H.curl(p, n, R, r, bounce(p, 1.32, 1.62), down=0.55, shade=r.uniform(0.88, 1.0))
    bm = bmesh.new()
    W = {}
    L = []  # dark lining behind the lower curls
    for z, k, w in ((1.33, 1.0, 0), (1.18, 1.03, 0.30), (1.045, 0.95, 0.75)):
        row = []
        for i in range(9):
            a = math.radians(82 + 196 * i / 8)
            v = bm.verts.new((0.252 * k * math.sin(a), 0.012 - 0.232 * k * math.cos(a), z))
            W[v] = {'head': 1 - w, 'hair': w} if w else {'head': 1}
            row.append(v)
        L.append(row)
    for a, b in zip(L, L[1:]):
        for i in range(8):
            bm.faces.new((b[i], b[i + 1], a[i + 1], a[i]))
    n = len(bm.verts)
    H.add(bm, 1.0, W, 2, 'hair', recalc=False)
    H.tone += [0.5] * n
    for row, (z, rx, ry, num, R, a0) in enumerate(
        ((1.290, 0.274, 0.254, 9, 0.070, 78), (1.185, 0.276, 0.252, 9, 0.072, 84), (1.080, 0.268, 0.238, 8, 0.070, 90))
    ):
        for i in range(num):
            az = a0 + (360 - 2 * a0) * i / (num - 1)
            a = math.radians(az + r.uniform(-3, 3))
            p = Vector((rx * math.sin(a), 0.012 - ry * math.cos(a), z + r.uniform(-0.014, 0.014)))
            nn = Vector((math.sin(a), -math.cos(a), 0.08)).normalized()
            w = (0.12, 0.38, 0.72)[row]
            H.curl(
                p,
                nn,
                R * r.uniform(0.95, 1.08),
                r,
                {'head': 1 - w, 'hair': w},
                down=0.10,
                shade=r.uniform(0.78, 0.98),
                edge=row == 2 or i in (0, num - 1),
            )
    return H


STYLES = {'Hair_short': short, 'Hair_full': full, 'Hair_long': long}
