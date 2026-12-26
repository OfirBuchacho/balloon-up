"""A giant teddy bear that claps. It sits on the floor, zero is under its middle, and looks towards z."""

from kit import *
from build_toy import node

FUR, FUR2, LIGHT, DARK = '#B9793F', '#A5683A', '#EBC28D', '#3A2A2E'
NECK = (0, 2.72, 0.05)
SHOULDER = (1.02, 2.28, 0.18)


def body():
    # a pear on its bottom, made along y
    prof = [(0.0, 0.0), (0.95, 0.03), (1.34, 0.34), (1.45, 0.86), (1.38, 1.42), (1.18, 1.98), (0.88, 2.48), (0.55, 2.80), (0, 2.9)]
    lathe('body', 'x', 0, 0, -0.10, prof, None, 14, phase=pi / 2 - pi / 14, sz=0.92, colf=lambda q, i: FUR2 if q % 2 and i % 2 else FUR)
    # belly: a light patch lying on the front, wherever that is

    def front(x, y, lift):
        r = next(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) for a, b in zip(prof, prof[1:]) if a[1] <= y <= b[1])
        return x, y, 0.92 * math.sqrt(max(0, r * r - x * x)) - 0.10 + lift

    n = 11
    for size, c, lift in ((1.0, FUR2, 0.015), (0.90, LIGHT, 0.035)):
        V = [front(0, 1.22, lift)]
        for r in (0.45, 0.86):
            V += [front(r * size * math.cos(a), 1.22 + r * 1.02 * size * math.sin(a), lift) for a in (2 * pi * i / n + 0.3 for i in range(n))]
        F = [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)] + [[1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n] for i in range(n)]
        Part('belly', 'x', V, orient(V, F, Vector((0, 1.22, 0))), c)
    # stitches down the middle of it
    for i in range(4):
        y = 0.74 + i * 0.32
        for s in (-1, 1):
            M = T(*front(0, y, 0.045)) @ Matrix.Rotation(s * 0.7, 4, 'Z')
            box('stitch', 'x', 0, -0.10, 0, 0.035, 0.20, 0.02, FUR2, 0, M=M)
    for s in (-1, 1):
        # legs, sitting: thick, straight ahead and a little out; the sole looks at you
        M = T(s * 0.80, 0.46, 0.62, yaw=s * 0.32)
        loft(
            'leg',
            'x',
            [
                (0, 0.04, -0.60, 0, 0),
                (0, 0.04, -0.40, 0.46, 0.44),
                (0, 0, 0.20, 0.47, 0.44),
                (0, 0.06, 0.62, 0.45, 0.50),
                (0, 0.10, 0.86, 0.40, 0.46),
                (0, 0.10, 0.93, 0.26, 0.32),
            ],
            FUR,
            10,
            M=M,
        )
        f = lambda x, y, r, c, d, sy=1: flat('pad', 'x', [(a, b, 0.935 + d) for a, b in ngon(x, y, r, 8, 0.2, sy)], c, (0, 0, 1), M)
        f(0, 0.02, 0.215, LIGHT, 0.004, 0.85)
        for x, y in ((-0.17, 0.27), (0, 0.33), (0.17, 0.27)):
            f(x, y, 0.066, LIGHT, 0.004)
    # a bow tie
    y, z = 2.52, 0.92
    lathe('knot', 'x', 0, y, z - 0.06, [(0.12, 0), (0.15, 0.08), (0.10, 0.18)], RED, 8, axis='z')
    for s in (-1, 1):
        V = [
            (s * 0.08, y - 0.08, z),
            (s * 0.08, y + 0.08, z),
            (s * 0.58, y + 0.27, z - 0.12),
            (s * 0.58, y - 0.27, z - 0.12),
            (s * 0.40, y, z + 0.12),
        ]
        Part('bow', 'x', V, orient(V, [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [0, 1, 2, 3]], Vector((s * 0.35, y, z - 0.02))), RED)
        V = [(a, b, c + 0.01) for a, b, c in ((s * 0.40, y, z + 0.12), (s * 0.52, y + 0.10, z - 0.0), (s * 0.52, y - 0.10, z - 0.0))]


def head():
    x, y, z = NECK
    O = T(0, y + 0.70, z + 0.12)
    prof = [
        (0, 0, -0.80, 0, 0),
        (0, 0, -0.72, 0.46, 0.42),
        (0, 0.02, -0.40, 0.84, 0.74),
        (0, 0.02, 0.02, 0.96, 0.84),
        (0, 0, 0.42, 0.82, 0.72),
        (0, -0.05, 0.72, 0.48, 0.44),
        (0, -0.07, 0.80, 0, 0),
    ]
    loft('head', 'x', prof, None, 14, M=O, colf=lambda q, i: FUR2 if q in (1, 3) and i % 2 else FUR)
    loft(
        'muzzle',
        'x',
        [(0, -0.24, 0.50, 0, 0), (0, -0.24, 0.58, 0.42, 0.33), (0, -0.23, 0.86, 0.37, 0.28), (0, -0.21, 1.00, 0.20, 0.16), (0, -0.21, 1.02, 0, 0)],
        LIGHT,
        10,
        M=O,
    )
    loft('nose', 'x', [(0, -0.07, 0.86, 0, 0), (0, -0.07, 0.90, 0.17, 0.115), (0, -0.07, 1.02, 0.14, 0.095), (0, -0.07, 1.06, 0, 0)], DARK, 8, M=O)
    box('lip', 'x', 0, -0.36, 1.015, 0.035, 0.16, 0.02, DARK, 0, M=O, pitch=0.10)
    for s in (-1, 1):
        # ears: a thick disc with a light middle
        M = O @ T(s * 0.72, 0.62, -0.10, yaw=-s * 0.25)
        lathe('ear', 'x', 0, 0, -0.14, [(0.30, 0), (0.37, 0.07), (0.37, 0.21), (0.30, 0.28)], FUR, 9, axis='z', M=M)
        flat('inear', 'x', [(a, b, 0.146) for a, b in ngon(0, -0.01, 0.23, 9)], LIGHT, (0, 0, 1), M)
        flat(
            'cheek',
            'x',
            [(a, b, 0.012) for a, b in ngon(0, 0, 0.115, 8)],
            '#EE8A6E',
            (0, 0, 1),
            O @ T(s * 0.60, -0.17, 0.585, yaw=s * 0.80, pitch=0.12),
        )


def eyes(shut):
    def f():
        x, y, z = NECK
        O = T(0, y + 0.70, z + 0.12)
        for s in (-1, 1):
            M = O @ T(s * 0.36, 0.16, 0.665, yaw=s * 0.42, pitch=-0.18)
            if shut:  # happy: two little arches
                pts = [(-0.17, -0.06), (-0.10, 0.06), (0, 0.10), (0.10, 0.06), (0.17, -0.06)]
                for (a, b), (c, d) in zip(pts, pts[1:]):
                    flat(
                        'arch', 'x', [(a, b - 0.036, 0.075), (c, d - 0.036, 0.075), (c, d + 0.036, 0.075), (a, b + 0.036, 0.075)], DARK, (0, 0, 1), M
                    )
            else:
                lathe('eye', 'x', 0, 0, -0.03, [(0.145, 0), (0.145, 0.06), (0.10, 0.10)], DARK, 9, axis='z', M=M, caps=(False, True))
                flat('shine', 'x', [(a, b, 0.076) for a, b in ngon(0.035, 0.05, 0.035, 6)], WHITE, (0, 0, 1), M)

    return f


def mouth(open_):
    def f():
        x, y, z = NECK
        O = T(0, y + 0.70, z + 0.12)
        if open_:
            on = lambda x, y: (x, y, 1.045 + (y + 0.345) * 0.85 - 1.1 * x * x)  # the lower half of the muzzle slopes back
            pts = [(-0.18, -0.345), (-0.13, -0.45), (0, -0.51), (0.13, -0.45), (0.18, -0.345), (0, -0.345)]
            for i in range(5):
                flat('mouth', 'x', [on(0, -0.40), on(*pts[i]), on(*pts[(i + 1) % 6])], '#7A2436', (0, -0.3, 1), O)
            flat(
                'tongue',
                'x',
                [(x, y - 0.006, z + 0.008) for x, y, z in (on(-0.08, -0.465), on(0, -0.50), on(0.08, -0.465), on(0, -0.43))],
                '#F58A8F',
                (0, -0.3, 1),
                O,
            )
        else:
            for s in (-1, 1):
                pts = [(0, -0.36), (s * 0.08, -0.40), (s * 0.17, -0.375)]
                for (a, b), (c, d) in zip(pts, pts[1:]):
                    flat(
                        'smile',
                        'x',
                        [
                            (a, b - 0.018, 1.02 - 1.4 * a * a),
                            (c, d - 0.018, 1.02 - 1.4 * c * c),
                            (c, d + 0.018, 1.02 - 1.4 * c * c),
                            (a, b + 0.018, 1.02 - 1.4 * a * a),
                        ],
                        DARK,
                        (0, 0, 1),
                        O,
                    )

    return f


def arm():
    """along z from the shoulder, one and a half metres; the paw looks to -x, so the two of them can meet"""
    loft(
        'arm',
        'x',
        [
            (0, 0, -0.28, 0, 0),
            (0, 0, -0.16, 0.30, 0.32),
            (0, 0, 0.25, 0.33, 0.33),
            (0, 0, 0.80, 0.29, 0.30),
            (0, 0, 1.18, 0.31, 0.35),
            (0, 0, 1.44, 0.24, 0.29),
            (0, 0, 1.55, 0, 0),
        ],
        None,
        10,
        colf=lambda q, i: FUR2 if q == 2 else FUR,
    )


def pad():
    f = lambda y, z, r, c: flat('pad', 'x', [(-0.318, y + b, z + a) for a, b in ngon(0, 0, r, 8)], c, (-1, 0, 0))
    f(-0.03, 1.08, 0.17, LIGHT)
    for y, z in ((-0.16, 1.30), (0.0, 1.35), (0.16, 1.30)):
        f(y, z, 0.055, LIGHT)


def note():
    """what a clap looks like: a star of short rays"""
    for i in range(8):
        a = i * pi / 4
        for z in (-1, 1):
            flat(
                'ray',
                'x',
                [(-0.05, 0.34, 0), (0.05, 0.34, 0), (0, 0.80 if i % 2 else 1.0, 0)],
                (YEL, WHITE)[i % 2],
                (0, 0, z),
                Matrix.Rotation(a, 4, 'Z'),
            )


def build():
    node('Body', (0, 0, 0), body)
    node('Head', NECK, head)
    node('Open', NECK, eyes(False), parent='Head', shade=0)
    node('Happy', NECK, eyes(True), parent='Head', shade=0)
    node('Smile', NECK, mouth(False), parent='Head', shade=0)
    node('Laugh', NECK, mouth(True), parent='Head', shade=0)
    node('Arm', (0, 0, 0), arm)
    node('Pad', (0, 0, 0), pad, parent='Arm', shade=0)
    node('Clap', (0, 0, 0), note, glow=True)
