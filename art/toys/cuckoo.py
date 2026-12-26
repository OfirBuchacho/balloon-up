"""Cuckoo clock for a wall. Zero is the middle of the dial, on the wall."""

from kit import *
from build_toy import node

DOOR = 1.16  # height of the middle of the little door
LEAF, LEAFD = GREEN, GREEND


def slope(x0, y0, x1, y1, rows, cols, z0, z1):
    """one side of the roof: rows of thick shingles, each lying on the one below"""
    L = math.hypot(x1 - x0, y1 - y0)
    a = math.atan2(y1 - y0, x1 - x0)
    M = T(x0, y0, (z0 + z1) / 2) @ Matrix.Rotation(a, 4, 'Z')
    for i in range(rows):
        s0, s1 = L * i / rows, L * (i + 1) / rows + 0.10
        t = 0.045 * (i % 2)
        box(
            'shingle',
            'x',
            (s0 + s1) / 2,
            0.02 + (0.10 if a < pi / 2 else 0.10) * 0 + t,
            0,
            s1 - s0,
            0.17,
            z1 - z0 + 0.06 * (i % 2),
            cols[i % len(cols)],
            0.035,
            M=M,
        )


def leaf(x, y, z, s, a, c):
    pts = [(0, 0), (0.20, 0.16), (0.24, 0.42), (0, 0.78), (-0.24, 0.42), (-0.20, 0.16)]
    M = T(x, y, z) @ Matrix.Rotation(a, 4, 'Z')
    V = [(px * s, py * s, 0) for px, py in pts] + [(0, 0.36 * s, 0.11 * s)]
    F = [[i, (i + 1) % 6, 6] for i in range(6)] + [[5, 4, 3, 2, 1, 0]]
    Part('leaf', 'x', V, F, c, M)


def body():
    y0, y1, top, hw, d = -1.22, 0.98, 2.28, 1.16, 0.86
    # house: one prism with a pointed front
    V = [(x, y, z) for z in (0, d) for x, y in ((-hw, y0), (hw, y0), (hw, y1), (0, top), (-hw, y1))]
    F = [[0, 1, 2, 3, 4], [5, 6, 7, 8, 9]] + [[i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i] for i in range(5)]
    Part('house', 'x', V, orient(V, F, Vector((0, 0.3, d / 2))), WOOD)
    # planks on the front, posts at the corners, a carved board under it
    for i, x in enumerate((-0.77, 0.77)):
        box('post', 'x', x * 1.42, y0, d - 0.02, 0.24, y1 - y0 - 0.05, 0.16, WOODD, 0.04)
    box('board', 'x', 0, y0 - 0.20, 0.47, 2.72, 0.26, 1.04, WOODD, 0.06)
    for i in range(5):
        box('tooth', 'x', -0.96 + i * 0.48, y0 - 0.36, d + 0.04, 0.30, 0.20, 0.12, OAK if i % 2 else YELD, 0.04, taper=(1.35, 1))
    slope(1.62, 0.62, 0, 2.50, 5, (RED, '#D94A3D'), -0.0, 1.18)
    slope(-1.62, 0.62, 0, 2.50, 5, (RED, '#D94A3D'), -0.0, 1.18)
    box('ridge', 'x', 0, 2.44, 0.60, 0.34, 0.20, 1.30, SKIRT, 0.06)
    lathe('ball', 'x', 0, 2.62, 1.02, [(0.05, 0), (0.17, 0.09), (0.17, 0.22), (0, 0.33)], YEL, 7)
    for x, a, s, c in ((-0.30, 0.95, 0.95, LEAF), (0.30, -0.95, 0.95, LEAF), (-0.12, 0.35, 0.8, LEAFD), (0.12, -0.35, 0.8, LEAFD)):
        leaf(x * 0.5, 2.34, 1.24, s, a, c)
    # the way out: dark inside, a cream frame around it
    flat(
        'dark',
        'x',
        [
            (-0.52, DOOR - 0.54, d + 0.006),
            (0.52, DOOR - 0.54, d + 0.006),
            (0.52, DOOR + 0.44, d + 0.006),
            (0.30, DOOR + 0.62, d + 0.006),
            (-0.30, DOOR + 0.62, d + 0.006),
            (-0.52, DOOR + 0.44, d + 0.006),
        ],
        '#3A2430',
        (0, 0, 1),
    )
    for x in (-0.60, 0.60):
        box('jamb', 'x', x, DOOR - 0.60, d + 0.04, 0.17, 1.12, 0.16, SKIRT, 0.04)
    box('sill', 'x', 0, DOOR - 0.72, d + 0.12, 1.50, 0.15, 0.34, SKIRT, 0.04)
    for s in (-1, 1):
        box('arch', 'x', s * 0.36, DOOR + 0.52, d + 0.04, 0.62, 0.16, 0.16, SKIRT, 0.04, roll=-s * 0.56)
    # dial
    lathe('rim', 'x', 0, -0.26, d - 0.02, [(0.80, 0), (0.80, 0.09), (0.70, 0.13)], SOFA, 14, axis='z', caps=(False, True))
    f = lambda pts, c, z: flat('dial', 'x', [(x, y - 0.26, d + 0.112 + z) for x, y in pts], c, (0, 0, 1))
    f(ngon(0, 0, 0.64, 14, pi / 14), CREAM, 0.006)
    for i in range(12):
        a, l, w = i * pi / 6, (0.15 if i % 3 == 0 else 0.07), 0.03
        q = lambda r, s: (r * math.sin(a) + s * w * math.cos(a), r * math.cos(a) - s * w * math.sin(a))
        f([q(0.58 - l, -1), q(0.58 - l, 1), q(0.58, 1), q(0.58, -1)], NAVY, 0.012)
    # two pine cones on chains
    for x, l in ((-0.62, 1.05), (0.62, 1.75)):
        box('chain', 'x', x, y0 - 0.30 - l, 0.42, 0.05, l, 0.05, NAVY, 0)
        prof = (
            [(0, 0)]
            + [
                (r, h)
                for i in range(4)
                for r, h in ((0.13 + 0.05 * math.sin((i + 0.6) * 0.75), 0.05 + i * 0.15), (0.20 + 0.06 * math.sin((i + 0.8) * 0.75), 0.13 + i * 0.15))
            ]
            + [(0.08, 0.72), (0, 0.74)]
        )
        lathe('cone', 'x', x, y0 - 0.30 - l - 0.70, 0.42, prof, None, 7, colf=lambda q, i: WOODD if q % 2 else '#9A5B34')


def shutter(s):
    def f():
        w = 0.50
        d = box('door', 'x', -s * w / 2 + s * 0.51, DOOR - 0.52, 0.94, w, 1.0, 0.07, SOFA, 0.02)
        x = -s * w / 2 + s * 0.51
        flat('heart', 'x', [(x - 0.13, DOOR, 0.978), (x, DOOR - 0.24, 0.978), (x + 0.13, DOOR, 0.978), (x, DOOR + 0.24, 0.978)], YEL, (0, 0, 1))

    return f


def hand(l, w, c, z):
    def f():
        V = [(-w, -0.10), (w, -0.10), (w * 0.8, l - 0.10), (0, l), (-w * 0.8, l - 0.10)]
        P = [(x, y - 0.26, zz) for zz in (z, z + 0.03) for x, y in V]
        Part('hand', 'x', P, orient(P, [[0, 1, 2, 3, 4], [5, 6, 7, 8, 9]] + [[i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i] for i in range(5)]), c)
        lathe('cap', 'x', 0, -0.26, z, [(0.07, 0), (0.07, 0.05)], RED, 7, axis='z')

    return f


def pendulum():
    box('rod', 'x', 0, -3.02, 0.62, 0.08, 1.9, 0.05, WOODD, 0)
    lathe('disc', 'x', 0, -3.05, 0.58, [(0.30, 0), (0.40, 0.05), (0.40, 0.10), (0.30, 0.15)], YEL, 10, axis='z')
    flat('mid', 'x', [(x, y - 3.05, 0.736) for x, y in ngon(0, 0, 0.17, 8)], ORG, (0, 0, 1))


def arm():
    """a folding lattice, one metre long; the game stretches it"""
    n = 4
    for i in range(n):
        for s in (-1, 1):
            a = math.atan2(0.44, 1 / n)
            l = math.hypot(0.44, 1 / n) + 0.05
            box(
                'bar',
                'x',
                s * 0.035,
                0,
                0,
                0.055,
                0.075,
                l,
                OAK if s > 0 else OAKD,
                0,
                M=T(0, DOOR - 0.035, (i + 0.5) / n) @ Matrix.Rotation(-s * a, 4, 'X'),
            )


def bird():
    y = DOOR
    prof = [(0, -0.44), (0.27, -0.38), (0.43, -0.16), (0.45, 0.04), (0.37, 0.20), (0.33, 0.30), (0.33, 0.42), (0.24, 0.54), (0, 0.58)]
    front = lambda q, i: CREAM if 1 <= q <= 3 and i in (6, 7) else YEL if q > 3 else YEL if q else YELD
    lathe('bird', 'x', 0, y, 0, prof, None, 9, colf=front, phase=pi / 18, sz=1.12)
    for s in (-1, 1):
        V, F = cbox(0.10, 0.44, 0.60, 0.035, taper=(1, 0.75), lean=0.06)
        Part('wing', 'x', V, F, ORG, T(s * 0.45, y - 0.24, -0.08, roll=s * 0.16) @ Matrix.Rotation(0.25, 4, 'X'))
        lathe('eye', 'x', s * 0.17, y + 0.37, 0.25, [(0.115, 0), (0.115, 0.05), (0.06, 0.10)], WHITE, 8, axis='z', caps=(False, True))
        flat('pupil', 'x', [(s * 0.155 + a, y + 0.365 + b, 0.356) for a, b in ngon(0, 0, 0.055, 6)], NAVY, (0, 0, 1))
    V = [(-0.15, y + 0.24, 0.30), (0.15, y + 0.24, 0.30), (0, y + 0.38, 0.32), (0, y + 0.22, 0.74)]
    Part('beak', 'x', V, orient(V, [[0, 1, 2], [0, 1, 3], [1, 2, 3], [2, 0, 3]]), RED)
    for x, a, h in ((-0.10, 0.5, 0.24), (0, 0, 0.32), (0.10, -0.5, 0.24)):
        box('tuft', 'x', x, y + 0.52, -0.02, 0.09, h, 0.09, RED, 0.02, roll=a, taper=(0.5, 0.5))
    V, F = cbox(0.36, 0.09, 0.50, 0.03, taper=(1, 1))
    Part('tail', 'x', V, F, ORG, T(0, y - 0.10, -0.62) @ Matrix.Rotation(0.45, 4, 'X'))


def beak():
    V = [(-0.12, DOOR + 0.225, 0.36), (0.12, DOOR + 0.225, 0.36), (0, DOOR + 0.13, 0.38), (0, DOOR + 0.205, 0.70)]
    Part('beak', 'x', V, orient(V, [[0, 1, 2], [0, 1, 3], [1, 2, 3], [2, 0, 3]]), '#C94437')


def build():
    node('Body', (0, 0, 0), body)
    node('DoorL', (-0.51, DOOR, 0.92), shutter(-1))
    node('DoorR', (0.51, DOOR, 0.92), shutter(1))
    node('HandH', (0, -0.26, 0.98), hand(0.36, 0.045, NAVY, 0.985))
    node('HandM', (0, -0.26, 1.02), hand(0.54, 0.032, NAVY, 1.02))
    node('Pendulum', (0, -1.35, 0.62), pendulum)
    node('Arm', (0, DOOR, 0), arm)
    node('Bird', (0, DOOR, 0), bird)
    node('Beak', (0, DOOR + 0.225, 0.36), beak, parent='Bird')
