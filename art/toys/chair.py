"""An office chair that spins. Zero is the floor under its middle, the back rest is behind it, at -z."""

from kit import *
from build_toy import node

CLOTH, CLOTH2, DARK, STEEL = ORG, '#E27F30', '#2E3550', '#9AA6BC'


def base():
    lathe('hub', 'x', 0, 0.20, 0, [(0.16, 0), (0.22, 0.05), (0.20, 0.22), (0.11, 0.30)], DARK, 10)
    for i in range(5):
        M = T(0, 0, 0, yaw=i * 2 * pi / 5 + 0.3)
        V = [
            (-0.11, 0.24, 0.10),
            (0.11, 0.24, 0.10),
            (0.11, 0.42, 0.10),
            (-0.11, 0.42, 0.10),
            (-0.07, 0.20, 0.80),
            (0.07, 0.20, 0.80),
            (0.07, 0.29, 0.80),
            (-0.07, 0.29, 0.80),
        ]
        Part('arm', 'x', V, orient(V, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]]), DARK, M)
        for s in (-1, 1):
            lathe('wheel', 'x', s * 0.055 - 0.03, 0.105, 0.76, [(0.10, 0), (0.105, 0.01), (0.105, 0.05), (0.10, 0.06)], '#1C2036', 8, M=M, axis='x')
    lathe('gas', 'x', 0, 0.45, 0, [(0.115, 0), (0.115, 0.42), (0.07, 0.43), (0.07, 0.85)], STEEL, 9, caps=(False, False))


def top():
    box('plate', 'x', 0, 1.22, 0, 0.72, 0.12, 0.72, DARK, 0.03)
    # a round cushion with a soft edge
    box('pan', 'x', 0, 1.33, 0.02, 1.62, 0.12, 1.60, DARK, 0.05)
    box('seat', 'x', 0, 1.42, 0.02, 1.70, 0.28, 1.68, CLOTH, 0.11)
    # the stem and the back, bent a little
    box('stem', 'x', 0, 1.10, -0.93, 0.26, 1.10, 0.10, DARK, 0.03)
    box('stemf', 'x', 0, 1.08, -0.62, 0.26, 0.12, 0.68, DARK, 0.03)
    n = 5
    w, r1, y0, y1 = 0.80, -0.90, 1.80, 3.30
    xs = [-w + 2 * w * i / n for i in range(n + 1)]
    bend = lambda x: 0.16 * (x / w) ** 2
    edge = [(y0 + 0.10, 0.0), (y0, 0.06), (y0, 0.20), (y0 + 0.10, 0.27), (y1 - 0.14, 0.27), (y1, 0.20), (y1, 0.06), (y1 - 0.14, 0.0)]
    V, F, C = [], [], []
    for x in xs:
        e = 1 if abs(x) < w - 0.01 else 0
        for y, d in edge:
            ym = (y0 + y1) / 2
            V.append((x, y if e else ym + (y - ym) * 0.88, r1 + bend(x) + (d if e else 0.05 + d * 0.62)))
    m = len(edge)
    for i in range(n):
        for j in range(m):
            F.append([i * m + j, (i + 1) * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m])
            C.append(CLOTH2 if j in (7,) else CLOTH)
    F += [list(range(m)), [n * m + j for j in range(m)]]
    C += [CLOTH, CLOTH]
    Part('rest', 'x', V, orient(V, F, Vector((0, 2.5, -0.72))), C)
    for y in (2.18, 2.78):  # two seams
        for i in range(1, n - 1):
            a, b = xs[i], xs[i + 1]
            z = lambda x: r1 + bend(x) + 0.276
            flat('seam', 'x', [(a, y, z(a)), (b, y, z(b)), (b, y + 0.05, z(b)), (a, y + 0.05, z(a))], CLOTH2, (0, 0, 1))
    lathe('lever', 'x', 0.40, 1.27, 0.12, [(0.035, 0), (0.035, 0.42), (0.065, 0.44), (0.065, 0.58), (0, 0.60)], YEL, 6, axis='x')


def lines():
    """what is left in the air behind something fast"""
    for y, r, a in ((2.10, 1.18, 0.0), (2.55, 1.30, 0.5), (3.00, 1.18, 0.2)):
        for s in (0, pi):
            n = 5
            for i in range(n):
                p = lambda j, h: (r * math.sin(s + a + 1.1 * j / n), y + h * (j / n), r * math.cos(s + a + 1.1 * j / n))
                q = [p(i, -0.035), p(i + 1, -0.035), p(i + 1, 0.035), p(i, 0.035)]
                flat('line', 'x', q, WHITE, (math.sin(s + a), 0, math.cos(s + a)))
                flat('line', 'x', q, WHITE, (-math.sin(s + a), 0, -math.cos(s + a)))


def build():
    node('Base', (0, 0, 0), base)
    node('Top', (0, 0, 0), top)
    node('Lines', (0, 0, 0), lines, glow=True)
