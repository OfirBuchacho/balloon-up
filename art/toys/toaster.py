"""A toaster that throws its toast. Zero is the counter under its middle, the lever is on the right."""

from kit import *
from build_toy import node

SHELL, SHELL2, DARK, STEEL = '#EF5B4C', '#D34A3D', '#2E3550', '#DCE4EE'
HIGH = 1.26  # the top of the toaster
SLOTS = (-0.22, 0.22)  # z of the two slots


def body():
    for x in (-0.72, 0.72):
        for z in (-0.38, 0.38):
            box('foot', 'x', x, 0, z, 0.22, 0.10, 0.18, DARK, 0.02)
    # the shell is a soft arch, seen from the front
    arch = [
        (-0.92, 0.08),
        (-0.96, 0.30),
        (-0.96, 0.86),
        (-0.88, 1.08),
        (-0.70, HIGH),
        (0.70, HIGH),
        (0.88, 1.08),
        (0.96, 0.86),
        (0.96, 0.30),
        (0.92, 0.08),
    ]
    n = len(arch)
    prof = [(-0.56, 0.93), (-0.50, 1.0), (0.50, 1.0), (0.56, 0.93)]
    V = [(x * k, 0.08 + (y - 0.08) * (k if y > 0.5 else 1), z) for z, k in prof for x, y in arch]
    F, C = [], []
    for a in range(3):
        for i in range(n):
            j = (i + 1) % n
            F.append([a * n + i, a * n + j, (a + 1) * n + j, (a + 1) * n + i])
            C.append(STEEL if i == 4 else SHELL2 if i in (0, 8) else SHELL)
    F += [list(range(n)), [3 * n + i for i in range(n)]]
    C += [SHELL, SHELL]
    Part('shell', 'x', V, orient(V, F, Vector((0, 0.6, 0))), C)
    box('belt', 'x', 0, 0.30, 0, 1.96, 0.09, 1.16, STEEL, 0.02)
    box('base', 'x', 0, 0.08, 0, 1.90, 0.13, 1.12, DARK, 0.03)
    # slots: a steel rim with the dark inside
    for z in SLOTS:
        box('rim', 'x', 0, HIGH - 0.005, z, 1.28, 0.035, 0.30, '#A9B4C6', 0.012)
        flat(
            'slot',
            'x',
            [(-0.57, HIGH + 0.034, z - 0.10), (0.57, HIGH + 0.034, z - 0.10), (0.57, HIGH + 0.034, z + 0.10), (-0.57, HIGH + 0.034, z + 0.10)],
            '#1B1624',
            (0, 1, 0),
        )
    # the front: a sun, a dial
    for i in range(8):
        a = i * pi / 4
        M = T(-0.36, 0.72, 0.565) @ Matrix.Rotation(a, 4, 'Z')
        flat('ray', 'x', [(-0.045, 0.215, 0.004), (0.045, 0.215, 0.004), (0, 0.315, 0.004)], YEL, (0, 0, 1), M)
    lathe('sun', 'x', -0.36, 0.72, 0.555, [(0.185, 0), (0.185, 0.03), (0.13, 0.055)], YEL, 10, axis='z', caps=(False, True))
    lathe('dial', 'x', 0.42, 0.70, 0.555, [(0.17, 0), (0.17, 0.05), (0.12, 0.09)], DARK, 9, axis='z', caps=(False, True))
    box('mark', 'x', 0.42, 0.76, 0.655, 0.035, 0.10, 0.02, CREAM, 0.004)
    box('track', 'x', 0.965, 0.42, 0, 0.02, 0.66, 0.12, '#1B1624', 0.004)
    # crumbs around it
    for x, z in ((0.55, 0.74), (0.72, 0.66), (-0.62, 0.70)):
        box('crumb', 'x', x, 0, z, 0.07, 0.04, 0.06, '#C98A45', 0.012, yaw=x * 5)


def lever():
    box('arm', 'x', 1.04, 1.00, 0, 0.16, 0.08, 0.09, DARK, 0.015)
    box('lever', 'x', 1.14, 0.965, 0, 0.13, 0.15, 0.32, YEL, 0.04)


def glow():
    """the wires, seen through the slots"""
    for z in SLOTS:
        flat(
            'hot',
            'x',
            [(-0.57, HIGH + 0.037, z - 0.10), (0.57, HIGH + 0.037, z - 0.10), (0.57, HIGH + 0.037, z + 0.10), (-0.57, HIGH + 0.037, z + 0.10)],
            '#FF8A2B',
            (0, 1, 0),
        )
        for i in range(6):
            x = -0.46 + i * 0.184
            flat(
                'wire',
                'x',
                [
                    (x - 0.03, HIGH + 0.040, z - 0.10),
                    (x + 0.03, HIGH + 0.040, z - 0.10),
                    (x + 0.03, HIGH + 0.040, z + 0.10),
                    (x - 0.03, HIGH + 0.040, z + 0.10),
                ],
                '#FFE27A',
                (0, 1, 0),
            )


def toast(face):
    """a slice, one metre is about its size; zero is its middle"""

    def f():
        s = [
            (-0.40, -0.46),
            (0.40, -0.46),
            (0.42, -0.42),
            (0.42, 0.12),
            (0.52, 0.22),
            (0.50, 0.38),
            (0.34, 0.48),
            (-0.34, 0.48),
            (-0.50, 0.38),
            (-0.52, 0.22),
            (-0.42, 0.12),
            (-0.42, -0.42),
        ]
        n = len(s)
        d = 0.075
        V = [(x, y, z) for z in (-d, d) for x, y in s]
        F = [list(range(n)), [n + i for i in range(n)]] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
        Part('crust', 'x', V, orient(V, F, Vector((0, 0, 0))), '#A8652F')
        for z in (-1, 1):
            in_ = [(x * 0.86, y * 0.86, z * (d + 0.006)) for x, y in s]
            # the slice isn't convex: the loaf below, the soft top above
            flat('bread', 'x', [in_[i] for i in (0, 1, 2, 3, 10, 11)], '#F0B565', (0, 0, z))
            flat('bread', 'x', [in_[i] for i in (3, 4, 5, 6, 7, 8, 9, 10)], '#F0B565', (0, 0, z))
        z = d + 0.012
        if face:
            for x in (-1, 1):
                flat('eye', 'x', [(a, b, z) for a, b in ngon(x * 0.15, 0.10, 0.045, 7, 0, 1.5)], '#5A2E17', (0, 0, 1))
                flat('cheek', 'x', [(a, b, z) for a, b in ngon(x * 0.27, -0.02, 0.05, 7)], '#EF7F62', (0, 0, 1))
            arc = [(-0.10, -0.01), (-0.05, -0.07), (0.05, -0.07), (0.10, -0.01)]
            up = [(-0.10, 0.01), (-0.04, -0.015), (0.04, -0.015), (0.10, 0.01)]
            for i in range(3):
                flat('smile', 'x', [(*arc[i], z), (*arc[i + 1], z), (*up[i + 1], z), (*up[i], z)], '#5A2E17', (0, 0, 1))
        else:
            box('butter', 'x', 0.05, -0.12, d + 0.05, 0.26, 0.22, 0.08, '#FFE27A', 0.02, roll=0.2)
            flat('melt', 'x', [(a, b, z) for a, b in ngon(0.03, -0.02, 0.25, 9, 0.2, 0.85)], '#FFD25A', (0, 0, 1))

    return f


def crumb():
    box('crumb', 'x', 0, -0.035, 0, 0.09, 0.07, 0.08, '#C98A45', 0.02)


def build():
    node('Body', (0, 0, 0), body)
    node('Lever', (0, 0, 0), lever)
    node('Glow', (0, 0, 0), glow, glow=True)
    node('ToastA', (0, 0, 0), toast(True), shade=0.3)
    node('ToastB', (0, 0, 0), toast(False), shade=0.3)
    node('Crumb', (0, 0, 0), crumb, shade=0)
