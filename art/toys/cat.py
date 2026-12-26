"""A giant cat asleep in its basket. Zero is the floor under the middle of the basket, the cat looks towards z."""

from kit import *
from build_toy import node

COAT, COAT2 = '#3A4A78', '#4A5D92'
SOCK = '#FFF4E2'
PINK = '#F58A8F'
NECK = (0, 0.92, 0.62)
SHOULDER = (0.40, 0.62, 0.62)
EYE = (0.265, 0.105, 0.425)  # seen from the middle of the head


def basket():
    n = 16
    wall = lambda q, i: (SOFA if i % 2 else SOFAD) if q in (0, 1) else (SOFA if q == 2 else CREAM2 if q > 3 else SOFAD)
    lathe(
        'basket',
        'x',
        0,
        0,
        0,
        [(1.50, 0), (1.72, 0.22), (1.78, 0.50), (1.62, 0.58), (1.48, 0.50), (1.40, 0.26), (0, 0.30)],
        None,
        n,
        colf=wall,
        caps=(False, False),
        sz=1.0,
    )
    lathe('pillow', 'x', 0, 0.20, 0, [(1.42, 0), (1.36, 0.12), (1.0, 0.19), (0, 0.20)], RED, n, caps=(False, False))


def stripes(q, i):
    return COAT2 if q % 2 == 1 and i in (1, 2, 3, 4, 5, 6) else COAT


def body():
    # belly down on the pillow, chest towards z
    loft(
        'body',
        'x',
        [
            (0, 0.80, -1.34, 0, 0),
            (0, 0.82, -1.24, 0.40, 0.36),
            (0, 0.90, -0.98, 0.62, 0.52),
            (0, 0.95, -0.62, 0.70, 0.57),
            (0, 0.94, -0.24, 0.68, 0.55),
            (0, 0.92, 0.12, 0.62, 0.52),
            (0, 0.90, 0.44, 0.55, 0.48),
            (0, 0.88, 0.72, 0.42, 0.40),
            (0, 0.86, 0.86, 0, 0),
        ],
        None,
        12,
        colf=lambda q, i: SOCK if q >= 6 and i in (7, 8, 9, 10) else stripes(q, i),
    )
    for s in (-1, 1):  # hips and back feet
        loft(
            'hip',
            'x',
            [
                (s * 0.58, 0.70, -1.10, 0, 0),
                (s * 0.60, 0.72, -1.00, 0.24, 0.30),
                (s * 0.64, 0.72, -0.72, 0.32, 0.38),
                (s * 0.62, 0.66, -0.40, 0.26, 0.30),
                (s * 0.60, 0.60, -0.22, 0, 0),
            ],
            COAT,
            8,
        )
        loft(
            'foot',
            'x',
            [
                (s * 0.70, 0.48, -0.62, 0, 0),
                (s * 0.70, 0.48, -0.56, 0.14, 0.11),
                (s * 0.72, 0.49, -0.24, 0.17, 0.13),
                (s * 0.72, 0.48, -0.08, 0.12, 0.10),
                (s * 0.72, 0.48, -0.03, 0, 0),
            ],
            SOCK,
            7,
        )
    # the front leg that stays down
    x = -0.36
    loft(
        'leg',
        'x',
        [
            (x, 0.62, 0.42, 0, 0),
            (x, 0.62, 0.50, 0.18, 0.20),
            (x, 0.56, 0.86, 0.17, 0.16),
            (x, 0.52, 1.06, 0.17, 0.14),
            (x, 0.51, 1.24, 0.20, 0.15),
            (x, 0.50, 1.42, 0.16, 0.12),
            (x, 0.50, 1.47, 0, 0),
        ],
        None,
        8,
        colf=lambda q, i: SOCK if q >= 3 else COAT,
    )
    lathe('collar', 'x', 0, 0.94, 0.50, [(0.46, 0), (0.49, 0.05), (0.46, 0.10)], RED, 12, axis='z', caps=(False, False))
    lathe('bell', 'x', 0, 0.50, 0.68, [(0, -0.10), (0.09, -0.05), (0.10, 0.02), (0.05, 0.10)], YEL, 7)


def arm():
    """the front leg that hits, one metre long, straight ahead; the game stretches it"""
    loft(
        'arm',
        'x',
        [(0, 0, -0.10, 0, 0), (0, 0, -0.02, 0.19, 0.21), (0, 0, 0.35, 0.18, 0.18), (0, 0, 0.72, 0.17, 0.16), (0, 0, 1.0, 0.16, 0.15)],
        None,
        9,
        colf=lambda q, i: SOCK if q >= 3 else COAT,
    )


def mitt():
    loft(
        'mitt',
        'x',
        [(0, 0, -0.16, 0.15, 0.14), (0, 0, -0.04, 0.27, 0.25), (0, 0, 0.16, 0.31, 0.28), (0, 0, 0.30, 0.22, 0.20), (0, 0, 0.345, 0, 0)],
        SOCK,
        9,
    )
    M = T(0, 0, 0.30)
    for a, b, r in ((0, -0.05, 0.10), (-0.13, 0.07, 0.052), (0, 0.12, 0.052), (0.13, 0.07, 0.052)):
        lathe('pad', 'x', a, b, 0, [(r, 0), (r * 0.8, 0.045), (0, 0.055)], PINK, 6, M=M, axis='z', caps=(False, False))


def head():
    x, y, z = NECK
    cy, cz = y + 0.36, z + 0.40
    O = Matrix.Translation((0, cy, cz))
    loft(
        'head',
        'x',
        [
            (0, 0, -0.46, 0, 0),
            (0, 0, -0.40, 0.34, 0.28),
            (0, 0.01, -0.18, 0.56, 0.46),
            (0, 0, 0.10, 0.60, 0.48),
            (0, -0.03, 0.32, 0.50, 0.40),
            (0, -0.06, 0.45, 0.30, 0.25),
            (0, -0.07, 0.49, 0, 0),
        ],
        None,
        12,
        M=O,
        colf=lambda q, i: COAT2 if q in (1, 2) and i in (2, 3) else COAT,
    )
    loft(
        'muzzle',
        'x',
        [(0, -0.17, 0.28, 0, 0), (0, -0.17, 0.32, 0.27, 0.17), (0, -0.16, 0.50, 0.24, 0.15), (0, -0.15, 0.58, 0.13, 0.09), (0, -0.15, 0.60, 0, 0)],
        SOCK,
        9,
        M=O,
    )
    V = [(-0.075, -0.055, 0.565), (0.075, -0.055, 0.565), (0, -0.14, 0.60), (0, -0.075, 0.635)]
    Part('nose', 'x', V, orient(V, [[0, 1, 2], [0, 1, 3], [1, 2, 3], [2, 0, 3]]), PINK, O)
    for s in (-1, 1):
        for a in (0, 1):  # ears: a coat outside, pink inside
            k = 1 - 0.36 * a
            b = (s * 0.36, 0.33, -0.02 + 0.055 * a)
            V = [
                (b[0] - 0.21 * k, b[1] - 0.03, b[2] - 0.02),
                (b[0] + 0.21 * k, b[1] - 0.03 - 0.10 * s * 0, b[2] - 0.02),
                (b[0], b[1] - 0.02, b[2] + 0.13 - 0.05 * a),
                (b[0] + s * 0.05, b[1] + 0.44 * k, b[2] - 0.03 + 0.02 * a),
            ]
            Part('ear', 'x', V, orient(V, [[0, 1, 2], [0, 1, 3], [1, 2, 3], [2, 0, 3]]), PINK if a else COAT, O @ Matrix.Rotation(-s * 0.18, 4, 'Z'))
        for i, t in enumerate((0.16, 0.0, -0.16)):  # whiskers
            V = [(s * 0.20, -0.17 + 0.03 * (1 - i), 0.46), (s * 0.20, -0.145 + 0.03 * (1 - i), 0.46), (s * 0.72, -0.15 + t, 0.40)]
            Part('whisker', 'x', V, [[0, 1, 2], [2, 1, 0]], WHITE, O)


def eyes(kind):
    def f():
        x, y, z = NECK
        O = Matrix.Translation((0, y + 0.36, z + 0.40))
        for s in ((-1,) if kind == 'L' else (1,) if kind == 'R' else (-1, 1)):
            M = O @ T(s * EYE[0], EYE[1], EYE[2], yaw=s * 0.52, pitch=-0.40)
            if kind == 'shut':
                pts = [(-0.14, 0.02), (-0.07, -0.035), (0, -0.05), (0.07, -0.035), (0.14, 0.02)]
                for (a, b), (c, d) in zip(pts, pts[1:]):
                    flat(
                        'lash', 'x', [(a, b - 0.022, 0.035), (c, d - 0.022, 0.035), (c, d + 0.022, 0.035), (a, b + 0.022, 0.035)], SOCK, (0, 0, 1), M
                    )
            elif kind == 'open':
                lathe('eye', 'x', 0, 0, 0, [(0.185, -0.06), (0.185, 0.03), (0.145, 0.055)], '#FFE14A', 10, axis='z', M=M, caps=(False, True))
            else:
                flat('pupil', 'x', [(a, b, 0.061) for a, b in ngon(0, 0, 0.066, 8, 0, 1.7)], '#1B2036', (0, 0, 1), M)
                flat('shine', 'x', [(a + 0.030, b + 0.050, 0.066) for a, b in ngon(0, 0, 0.024, 5)], WHITE, (0, 0, 1), M)

    return f


def tail(i):
    """three pieces, each along z from its own pivot"""
    r = (0.17, 0.16, 0.14, 0.12)

    def f():
        a, b = r[i], r[i + 1]
        rings = [(0, 0, -0.04, 0, 0), (0, 0, 0, a * 0.92, a * 0.92), (0, 0, 0.30, (a + b) / 2, (a + b) / 2), (0, 0, 0.62, b, b)]
        rings += [(0, 0, 0.72, b * 0.55, b * 0.55), (0, 0, 0.75, 0, 0)] if i == 2 else [(0, 0, 0.66, 0, 0)]
        loft('tail', 'x', rings, None, 7, colf=lambda q, k: SOCK if i == 2 and q >= 2 else COAT2 if q == 1 else COAT)

    return f


def build():
    x, y, z = NECK
    node('Basket', (0, 0, 0), basket)
    node('Body', (0, 0.32, 0), body)
    node('Head', NECK, head)
    node('EyesShut', NECK, eyes('shut'), parent='Head', shade=0)
    node('EyesOpen', NECK, eyes('open'), parent='Head', shade=0)
    for s, n in ((-1, 'L'), (1, 'R')):
        node('Pupil' + n, (s * EYE[0], y + 0.36 + EYE[1], z + 0.40 + EYE[2]), eyes(n), parent='Head', shade=0)
    node('Arm', (0, 0, 0), arm)
    node('Mitt', (0, 0, 0), mitt)
    for i in range(3):
        node(f'Tail{i + 1}', (0, 0, 0), tail(i))
