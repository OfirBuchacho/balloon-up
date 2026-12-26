"""A box with a doll on a spring. Stands on the floor, zero is the middle of the box. The coils are one metre long, the game stretches them."""

from kit import *
from build_toy import node

W2, TOP = 0.75, 1.0  # half the width of the box, height of the box without its lid


def body():
    c = 0.10
    box('core', 'x', 0, 0.06, 0, 2 * W2 - 0.10, TOP - 0.10, 2 * W2 - 0.10, SOFA, 0.02)
    flat(
        'hole',
        'x',
        [(-0.62, TOP - 0.03, -0.62), (0.62, TOP - 0.03, -0.62), (0.62, TOP - 0.03, 0.62), (-0.62, TOP - 0.03, 0.62)],
        '#2E1B28',
        (0, 1, 0),
    )
    for x in (-1, 1):
        for z in (-1, 1):
            box('post', 'x', x * (W2 - c), 0, z * (W2 - c), 0.20, TOP, 0.20, YEL, 0.045)
    for y, h in ((0.0, 0.17), (TOP - 0.15, 0.15)):
        for s in (-1, 1):
            box('railx', 'x', 0, y, s * (W2 - 0.08), 2 * W2 - 0.34, h, 0.15, YEL, 0.04)
            box('railz', 'x', s * (W2 - 0.08), y, 0, 0.15, h, 2 * W2 - 0.34, YEL, 0.04)
    # a picture on every side: a star in front and behind, a diamond on the others
    star = lambda r: [
        (r * (1 if i % 2 == 0 else 0.46) * math.sin(i * pi / 5), r * (1 if i % 2 == 0 else 0.46) * math.cos(i * pi / 5)) for i in range(10)
    ]
    for a in range(4):
        M = T(0, 0, 0, yaw=a * pi / 2)
        z = W2 - 0.05
        f = lambda pts, col, d: flat('sign', 'x', [(x, y + 0.505, z + d) for x, y in pts], col, (0, 0, 1), M)
        f(ngon(0, 0, 0.31, 10, pi / 10), CREAM, 0.007)
        if a % 2 == 0:
            for i in range(5):  # a star is not convex, so it's drawn in kites
                p = star(0.27)
                f([(0, 0), p[(2 * i - 1) % 10], p[2 * i], p[2 * i + 1]], RED, 0.013)
        else:
            f([(0, -0.24), (0.17, 0), (0, 0.24), (-0.17, 0)], PURP, 0.013)


def lid():
    box('lid', 'x', 0, TOP, 0, 2 * W2 + 0.08, 0.13, 2 * W2 + 0.08, RED, 0.045)
    box('lidt', 'x', 0, TOP + 0.13, 0, 1.06, 0.05, 1.06, YEL, 0.03)
    flat(
        'under',
        'x',
        [(-0.66, TOP - 0.004, -0.66), (0.66, TOP - 0.004, -0.66), (0.66, TOP - 0.004, 0.66), (-0.66, TOP - 0.004, 0.66)],
        CREAM,
        (0, -1, 0),
    )


def crank():
    lathe('axle', 'x', W2 - 0.06, 0.52, 0, [(0.05, 0), (0.05, 0.24)], NAVY, 6, axis='x')
    lathe('hub', 'x', W2 - 0.02, 0.52, 0, [(0.12, 0), (0.12, 0.06)], YEL, 8, axis='x')
    box('arm', 'x', W2 + 0.17, 0.46, 0, 0.07, 0.42, 0.10, NAVY, 0.02)
    lathe('grip', 'x', W2 + 0.18, 0.84, 0, [(0.05, 0), (0.05, 0.05), (0.10, 0.08), (0.11, 0.18), (0.07, 0.25)], RED, 7, axis='x')


def coil(a, b):
    """cloth over a spring: three soft folds"""

    def f():
        prof = []
        for i in range(3):
            prof += [(0.26, i / 3), (0.40, (i + 0.5) / 3)]
        lathe('coil', 'x', 0, 0, 0, prof + [(0.26, 1.0)], None, 9, colf=lambda q, i: a if (q // 2) % 2 == 0 else b, caps=(False, False))

    return f


def doll():
    SKIN = '#FFD3A8'
    # dress and ruffle
    lathe(
        'dress',
        'x',
        0,
        0,
        0,
        [(0.40, 0), (0.44, 0.10), (0.36, 0.34), (0.24, 0.52)],
        None,
        10,
        colf=lambda q, i: (RED if i % 10 < 5 else SOFA) if q >= 0 else NAVY,
    )
    lathe('ruffle', 'x', 0, 0.47, 0, [(0.20, 0), (0.45, 0.03), (0.40, 0.10), (0.18, 0.14)], CREAM, 10)
    for y in (0.16, 0.32):
        lathe('button', 'x', 0, y, 0.38 if y < 0.2 else 0.32, [(0.055, 0), (0.055, 0.03), (0, 0.05)], YEL, 6, axis='z', caps=(False, False))
    # arms wide open, big gloves
    for s in (-1, 1):
        M = T(s * 0.30, 0.42, 0.02) @ Matrix.Rotation(-s * 1.12, 4, 'Z')
        lathe('sleeve', 'x', 0, 0, 0, [(0.10, 0), (0.13, 0.30), (0.17, 0.44)], SOFA if s < 0 else RED, 7, M=M)
        lathe('cuff', 'x', 0, 0.42, 0, [(0.19, 0), (0.19, 0.07)], YEL, 7, M=M)
        lathe('glove', 'x', 0, 0.48, 0, [(0.09, 0), (0.19, 0.08), (0.21, 0.20), (0.13, 0.33), (0, 0.36)], WHITE, 7, M=M)
        lathe(
            'thumb', 'x', 0, 0, 0, [(0.06, 0), (0.08, 0.08), (0, 0.17)], WHITE, 5, M=M @ T(-s * 0.13, 0.58, 0.05) @ Matrix.Rotation(s * 0.9, 4, 'Z')
        )
    # head
    lathe(
        'head',
        'x',
        0,
        0.56,
        0,
        [(0, 0), (0.24, 0.05), (0.39, 0.20), (0.43, 0.38), (0.39, 0.55), (0.26, 0.68), (0, 0.74)],
        SKIN,
        10,
        phase=pi / 2 - pi / 10,
    )
    for s in (-1, 1):
        M = T(0, 0, 0, yaw=s * 0.42)
        lathe('eye', 'x', 0, 1.00, 0.375, [(0.105, 0), (0.105, 0.03), (0.07, 0.055)], WHITE, 8, axis='z', M=M, caps=(False, True))
        flat('pupil', 'x', [(a - s * 0.012, b + 0.995, 0.436) for a, b in ngon(0, 0, 0.052, 6)], NAVY, (0, 0, 1), M)
        box('brow', 'x', 0, 0, 0, 0.17, 0.035, 0.05, '#8A4A2E', 0.01, M=M @ T(0, 1.112, 0.385) @ Matrix.Rotation(-s * 0.22, 4, 'Z'))
        M = T(0, 0, 0, yaw=s * 0.80)
        flat('cheek', 'x', [(a, b + 0.86, 0.418) for a, b in ngon(0, 0, 0.075, 7)], '#F58A7A', (0, 0, 1), M)
    lathe('nose', 'x', 0, 0.93, 0.40, [(0.06, 0), (0.10, 0.05), (0.085, 0.12), (0, 0.16)], RED, 7, axis='z', caps=(False, False))
    arc = [(-0.17, 0.835), (-0.10, 0.775), (0, 0.755), (0.10, 0.775), (0.17, 0.835)]
    up = [(-0.17, 0.850), (-0.09, 0.825), (0, 0.815), (0.09, 0.825), (0.17, 0.850)]
    for i in range(4):
        q = [arc[i], arc[i + 1], up[i + 1], up[i]]
        flat('smile', 'x', [(x, y, 0.427 - 0.55 * x * x) for x, y in q], '#7A2436', (0, 0, 1))
    # jester's hat: a band and three soft horns with bells
    lathe('band', 'x', 0, 1.165, 0, [(0.415, 0), (0.425, 0.09), (0.36, 0.13)], YEL, 10, phase=pi / 2 - pi / 10)
    for a, tilt, c, l in ((-1, 1.02, RED, 0.56), (1, -1.02, SOFA, 0.56), (0, 0, PURP, 0.52)):
        M = T(a * 0.13, 1.235, -0.02 - 0.05 * (a == 0)) @ Matrix.Rotation(tilt * 0.55, 4, 'Z') @ Matrix.Rotation(-0.35 * (a == 0), 4, 'X')
        lathe('horn', 'x', 0, 0, 0, [(0.27, -0.03), (0.22, l * 0.42), (0.07, l)], c, 7, M=M, caps=(False, True))
        lathe('bell', 'x', 0, l - 0.03, 0, [(0.03, 0), (0.095, 0.05), (0.095, 0.12), (0, 0.18)], YEL, 6, M=M)


def build():
    node('Box', (0, 0, 0), body)
    node('Lid', (0, TOP, -W2), lid)
    node('Crank', (W2, 0.52, 0), crank)
    for i, (a, b) in enumerate(((YEL, RED), (RED, YEL), (YEL, RED), (RED, YEL))):
        node(f'Coil{i + 1}', (0, 0, 0), coil(a, b), shade=0.35)
    node('Doll', (0, 0, 0), doll)
