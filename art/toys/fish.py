"""The fish on TV. Zero is the middle of the screen, z comes out of it. The flat fish swims in the picture until it jumps out as a real one."""

from kit import *
from build_toy import node


def flatfish():
    f = lambda pts, c, z: flat('f', 'x', [(x, y, z) for x, y in pts], c, (0, 0, 1))
    f([(-0.46, 0), (-1.12, 0.48), (-0.98, 0), (-1.12, -0.50)], ORG, 0)
    f([(0.30, 0.52), (-0.10, 0.82), (-0.28, 0.44)], ORG, 0.001)
    f(ngon(0.15, 0, 0.78, 8, pi / 8, 0.72), YEL, 0.003)
    f([(0.05, 0.05), (-0.25, 0.16), (-0.22, -0.16)], ORG, 0.005)
    f(ngon(0.52, 0.14, 0.13, 8), WHITE, 0.006)
    f(ngon(0.55, 0.14, 0.065, 6), '#22304F', 0.009)


def body():
    """a real one, nose along z"""
    st = lambda q, i: CREAM if i in (6, 7) else ORG if q in (3, 5) else YEL
    loft(
        'fish',
        'x',
        [
            (0, 0, 0.66, 0, 0),
            (0, 0, 0.62, 0.11, 0.12),
            (0, 0, 0.46, 0.23, 0.31),
            (0, 0, 0.20, 0.30, 0.44),
            (0, 0, 0.02, 0.30, 0.45),
            (0, 0, -0.18, 0.26, 0.40),
            (0, 0, -0.32, 0.20, 0.31),
            (0, 0, -0.52, 0.10, 0.16),
            (0, 0, -0.60, 0, 0),
        ][::-1],
        None,
        9,
        colf=lambda q, i: st(q, i),
    )
    for s in (-1, 1):
        M = T(s * 0.215, 0.10, 0.40, yaw=s * 1.12)
        lathe('eye', 'x', 0, 0, 0, [(0.15, 0), (0.15, 0.05), (0.10, 0.09)], WHITE, 9, axis='z', M=M, caps=(False, True))
        flat('pupil', 'x', [(a + 0.01, b, 0.094) for a, b in ngon(0, 0, 0.075, 7)], '#22304F', (0, 0, 1), M)
        V, F = cbox(0.05, 0.26, 0.34, 0.015, taper=(1, 0.6), lean=-0.10)
        Part('fin', 'x', V, F, ORG, T(s * 0.27, -0.06, 0.02) @ Matrix.Rotation(s * 1.9, 4, 'Z') @ Matrix.Rotation(-0.3, 4, 'X'))
    lathe('lips', 'x', 0, -0.03, 0.62, [(0.09, 0), (0.12, 0.05), (0.07, 0.10), (0.03, 0.06)], RED, 8, axis='z', caps=(False, True))
    V = [(0, 0.36, 0.30), (0, 0.74, 0.02), (0, 0.70, -0.20), (0, 0.30, -0.36), (0.05, 0.38, 0), (-0.05, 0.38, 0)]
    Part('top', 'x', V, orient(V, [[0, 1, 4], [1, 2, 4], [2, 3, 4], [0, 1, 5], [1, 2, 5], [2, 3, 5]]), ORG)


def tail():
    V = [(0, 0, -0.50), (0, 0.42, -0.98), (0, 0.10, -0.86), (0, -0.10, -0.86), (0, -0.42, -0.98), (0.05, 0, -0.66), (-0.05, 0, -0.66)]
    F = []
    for k in (5, 6):
        F += [[0, 1, k], [1, 2, k], [2, 3, k], [3, 4, k], [4, 0, k]]
    Part('tail', 'x', V, orient(V, F), ORG)


def drop():
    lathe('drop', 'x', 0, 0, 0, [(0, -0.09), (0.07, -0.02), (0.05, 0.05), (0, 0.15)], '#BFE9FF', 5, caps=(False, False))


def ring():
    n = 18
    V = [(r * math.cos(2 * pi * i / n), r * math.sin(2 * pi * i / n), 0) for r in (0.80, 1.0) for i in range(n)]
    Part('ring', 'x', V, [[i, (i + 1) % n, n + (i + 1) % n, n + i][::-1] for i in range(n)], '#E4F6FF')


def build():
    node('Flat', (0, 0, 0), flatfish, glow=True)
    node('Ring', (0, 0, 0), ring, glow=True)
    node('Fish', (0, 0, 0), body)
    node('Tail', (0, 0, -0.50), tail, parent='Fish')
    node('Drop', (0, 0, 0), drop, glow=True)
