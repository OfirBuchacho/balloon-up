"""A fridge somebody lives in. Zero is the floor under its middle, the doors look towards z. The upper door opens."""

from kit import *
from build_toy import node

MINT, MINT2, STEEL, ICE = '#6CC4BC', '#58ACA4', '#DCE4EE', '#EAF6FF'
W2, D2, H = 1.70, 1.40, 6.50
SPLIT = 2.62  # the top of the lower door
HINGE = (-1.64, 0, 1.18)


def body():
    for x in (-1.4, 1.4):
        for z in (-1.1, 1.0):
            box('foot', 'x', x, 0, z, 0.30, 0.16, 0.30, NAVY, 0.03)
    t = 0.16
    # walls around the open part, and the closed part below
    box('low', 'x', 0, 0.12, -0.12, 2 * W2, SPLIT - 0.10, 2 * D2 - 0.24, MINT, 0.08)
    for s in (-1, 1):
        box('side', 'x', s * (W2 - t / 2), SPLIT - 0.06, -0.12, t, H - SPLIT + 0.06, 2 * D2 - 0.24, MINT, 0.05)
    box('roof', 'x', 0, H - t, -0.12, 2 * W2, t, 2 * D2 - 0.24, MINT, 0.05)
    box('back', 'x', 0, SPLIT, -D2 + 0.10, 2 * W2 - 0.2, H - SPLIT - 0.1, 0.18, MINT2, 0.02)
    # the lower door with its handle, a grille at the bottom
    box('door2', 'x', 0, 0.42, 1.27, 2 * W2 - 0.04, SPLIT - 0.50, 0.26, MINT, 0.07)
    box('grille', 'x', 0, 0.14, 1.20, 3.0, 0.22, 0.10, NAVY, 0.02)
    for y in (1.05, 1.95):
        box('hold', 'x', 1.36, y, 1.43, 0.13, 0.13, 0.12, STEEL, 0.02)
    box('handle', 'x', 1.36, 0.92, 1.53, 0.15, 1.30, 0.13, STEEL, 0.04)


def inside():
    """its own light: the walls are drawn as they are"""
    x, y0, y1, z0, z1 = W2 - 0.17, SPLIT + 0.02, H - 0.17, -D2 + 0.20, 1.14
    q = lambda p, n, c: flat('inside', 'x', p, c, n)
    q([(-x, y0, z0), (x, y0, z0), (x, y1, z0), (-x, y1, z0)], (0, 0, 1), '#DDF1FF')
    q([(-x, y0, z0), (-x, y0, z1), (-x, y1, z1), (-x, y1, z0)], (1, 0, 0), '#B7DCF3')
    q([(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)], (-1, 0, 0), '#C4E4F7')
    q([(-x, y0 + 0.03, z0), (x, y0 + 0.03, z0), (x, y0 + 0.03, z1), (-x, y0 + 0.03, z1)], (0, 1, 0), '#A9D3EC')
    q([(-x, y1, z0), (x, y1, z0), (x, y1, z1), (-x, y1, z1)], (0, -1, 0), '#F1FAFF')


def food():
    box('shelf', 'x', 0, 5.00, -0.30, 2 * W2 - 0.34, 0.07, 1.75, '#CBE9F8', 0.015)
    # upper shelf
    y = 5.07
    box('milk', 'x', -1.05, y, -0.10, 0.44, 0.62, 0.44, WHITE, 0.03)
    V = [(-0.22, 0.62, -0.22), (0.22, 0.62, -0.22), (0.22, 0.62, 0.22), (-0.22, 0.62, 0.22), (-0.22, 0.86, 0), (0.22, 0.86, 0)]
    Part('milktop', 'x', V, orient(V, [[0, 1, 2, 3], [0, 1, 5, 4], [3, 2, 5, 4], [0, 3, 4], [1, 2, 5]]), BLU, T(-1.05, y, -0.10))
    flat('label', 'x', [(a - 1.05, b + y, 0.127) for a, b in rect(0, 0.30, 0.34, 0.30)], BLU, (0, 0, 1))
    # cheese with holes
    V = [(-0.42, 0, 0.24), (0.42, 0, 0.24), (-0.42, 0, -0.30), (-0.42, 0.40, 0.24), (0.42, 0.40, 0.24), (-0.42, 0.40, -0.30)]
    Part('cheese', 'x', V, orient(V, [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]]), YEL, T(-0.18, y, 0.05))
    for a, b, r in ((-0.36, 0.14, 0.055), (-0.10, 0.26, 0.07), (0.08, 0.11, 0.05)):
        flat('hole', 'x', [(u, v + y, 0.293) for u, v in ngon(a, b, r, 7)], YELD, (0, 0, 1))
    # a jar of jam and a pepper
    lathe('jar', 'x', 0.62, y, 0.05, [(0.21, 0), (0.23, 0.05), (0.23, 0.36), (0.17, 0.44)], '#C73E5C', 9)
    lathe('jarlid', 'x', 0.62, y + 0.44, 0.05, [(0.20, 0), (0.20, 0.10)], CREAM, 9)
    lathe('egg', 'x', 1.12, y, 0.22, [(0, 0), (0.13, 0.05), (0.16, 0.16), (0.10, 0.31), (0, 0.38)], '#FFE9CC', 8)
    lathe('egg', 'x', 1.24, y, -0.12, [(0, 0), (0.13, 0.05), (0.16, 0.16), (0.10, 0.31), (0, 0.38)], '#F6D5B0', 8)
    # below: half a watermelon and a carrot, the middle is free
    y = SPLIT + 0.06
    n = 9
    for x0, r, c in ((0, 0.62, GREEND), (0, 0.55, '#EAF7D8'), (0, 0.50, RED)):
        d = 0.24 + (0.62 - r) * 0.06
        P = [(-r * math.cos(pi * i / n), r * math.sin(pi * i / n)) for i in range(n + 1)]
        V = [(a, b, z) for z in (-d, d) for a, b in P]
        m = n + 1
        F = [list(range(m)), [m + i for i in range(m)]] + [[i, (i + 1) % m, m + (i + 1) % m, m + i] for i in range(m)]
        Part('melon', 'x', V, orient(V, F, Vector((0, r * 0.4, 0))), c, T(-0.92, y, -0.55, yaw=0.35))
    for a, b in ((-0.22, 0.15), (0.02, 0.32), (0.22, 0.14), (-0.02, 0.12)):
        flat('seed', 'x', [(u, v, 0.253) for u, v in ngon(a, b, 0.035, 5, pi / 2, 1.5)], '#2B2233', (0, 0, 1), T(-0.92, y, -0.55, yaw=0.35))
    lathe('carrot', 'x', 1.10, y + 0.13, -0.62, [(0.03, 0), (0.12, 0.42), (0.13, 0.62), (0.05, 0.70)], ORG, 7, M=T(0, 0, 0), axis='z')
    lathe('leaves', 'x', 1.10, y + 0.13, 0.05, [(0.03, 0), (0.12, 0.10), (0.05, 0.30), (0, 0.34)], GREEN, 6, axis='z')


def door():
    x, _, z = HINGE
    w = 2 * W2 - 0.04
    box('door', 'x', 0, SPLIT + 0.04, 1.27, w, H - SPLIT - 0.10, 0.26, MINT, 0.07)
    flat(
        'lining', 'x', [(-1.48, SPLIT + 0.18, 1.132), (1.48, SPLIT + 0.18, 1.132), (1.48, H - 0.20, 1.132), (-1.48, H - 0.20, 1.132)], ICE, (0, 0, -1)
    )
    # racks inside the door
    for y, c in ((3.05, 1), (4.45, 2)):
        box('rack', 'x', 0, y, 1.02, 2.70, 0.36, 0.26, '#B9DDF0', 0.03)
        for i in range(3):
            a = -0.85 + i * 0.82 + 0.1 * c
            col = ((GREEN, RED, YEL), (ORG, PURP, BLU))[c - 1][i]
            lathe('bottle', 'x', a, y + 0.10, 1.02, [(0.13, 0), (0.14, 0.05), (0.14, 0.50), (0.06, 0.68), (0.06, 0.80)], col, 7)
            lathe('cap', 'x', a, y + 0.90, 1.02, [(0.075, 0), (0.075, 0.07)], WHITE, 7)
    for y in (3.35, 4.95):
        box('hold', 'x', 1.36, y, 1.43, 0.13, 0.13, 0.12, STEEL, 0.02)
    box('handle', 'x', 1.36, 3.22, 1.53, 0.15, 2.0, 0.13, STEEL, 0.04)
    # magnets, a drawing held by one of them, a list
    f = lambda pts, c, d=0.0: flat('note', 'x', [(a, b, 1.406 + d) for a, b in pts], c, (0, 0, 1))
    f(rect(-0.62, 5.02, 0.98, 0.78), CREAM)
    f(rect(-0.62, 4.74, 0.98, 0.22), GREEN, 0.004)
    f(ngon(-0.92, 5.22, 0.10, 8), YEL, 0.004)
    f(ngon(-0.42, 5.06, 0.17, 9, 0, 1.12), RED, 0.004)
    f([(-0.43, 4.87), (-0.41, 4.87), (-0.41, 4.70), (-0.43, 4.70)], NAVY, 0.006)
    f(rect(0.52, 5.40, 0.62, 0.86), '#FFE27A')
    for i in range(4):
        f(rect(0.50 - 0.04 * (i % 2), 5.64 - i * 0.16, 0.40 - 0.08 * (i % 2), 0.035), NAVY, 0.004)
    for a, b, c in ((-0.62, 5.36, BLU), (0.52, 5.78, RED), (-0.95, 3.55, YEL), (-0.55, 3.72, PURP), (0.35, 3.60, ORG)):
        lathe('magnet', 'x', a, b, 1.40, [(0.075, 0), (0.075, 0.05), (0.05, 0.075)], c, 7, axis='z', caps=(False, True))


def light():
    lathe('bulb', 'x', 0, 6.12, -0.95, [(0.16, 0), (0.24, 0.08), (0.24, 0.18)], '#FFFBE0', 8)


def penguin():
    """zero is under its feet"""
    y = 0.10
    loft(
        'body',
        'x',
        [
            (0, 0, -0.02, 0, 0),
            (0, 0, 0.02, 0.34, 0.30),
            (0, 0, 0.30, 0.44, 0.38),
            (0, 0, 0.72, 0.40, 0.34),
            (0, 0, 1.02, 0.32, 0.29),
            (0, 0.01, 1.30, 0.33, 0.30),
            (0, 0.01, 1.52, 0.22, 0.20),
            (0, 0.01, 1.60, 0, 0),
        ],
        None,
        12,
        M=T(0, y, 0) @ Matrix.Rotation(-pi / 2, 4, 'X'),
        colf=lambda q, i: (WHITE if q < 4 else NAVY) if i in (7, 8, 9, 10) else NAVY,
    )
    for s in (-1, 1):
        box('foot', 'x', s * 0.18, 0, 0.16, 0.26, 0.09, 0.42, ORG, 0.03, yaw=s * 0.2)
        lathe('white', 'x', s * 0.145, y + 1.30, 0.245, [(0.115, 0), (0.115, 0.04), (0.08, 0.06)], WHITE, 8, axis='z', caps=(False, True))
        flat('pupil', 'x', [(a, b, 0.310) for a, b in ngon(s * 0.125, y + 1.295, 0.05, 7)], '#1B2036', (0, 0, 1))
        flat('cheek', 'x', [(a, b, 0.302 - 0.05) for a, b in ngon(s * 0.27, y + 1.14, 0.055, 7)], '#F58A7A', (s * 0.5, 0, 1))
    lathe('scarf', 'x', 0, y + 0.94, 0, [(0.33, 0), (0.41, 0.05), (0.41, 0.14), (0.33, 0.20)], RED, 11)
    box('scarfend', 'x', 0.20, y + 0.56, 0.36, 0.20, 0.44, 0.08, RED, 0.03, roll=0.12)
    box('fringe', 'x', 0.232, y + 0.50, 0.36, 0.20, 0.08, 0.085, YEL, 0.01, roll=0.12)
    # a woolly hat
    lathe(
        'hat',
        'x',
        0,
        y + 1.44,
        0,
        [(0.30, 0), (0.33, 0.04), (0.33, 0.14), (0.29, 0.16), (0.25, 0.32), (0.10, 0.44)],
        None,
        10,
        colf=lambda q, i: CREAM if q < 3 else (RED if i % 2 else '#D94A3D'),
    )
    lathe('pom', 'x', 0, y + 1.86, 0, [(0, 0), (0.10, 0.04), (0.11, 0.12), (0, 0.20)], CREAM, 7)


def beak(open_):
    def f():
        y = 1.10
        if open_:  # blowing: a round little mouth
            lathe('beak', 'x', 0, y + 0.07, 0.26, [(0.11, 0), (0.10, 0.14), (0.075, 0.20)], ORG, 8, axis='z', caps=(False, False))
            lathe('mouth', 'x', 0, y + 0.07, 0.40, [(0.085, 0), (0, 0.001)], '#7A2436', 8, axis='z', caps=(False, False))
        else:
            V = [(-0.10, y + 0.12, 0.27), (0.10, y + 0.12, 0.27), (0, y + 0.02, 0.29), (0, y + 0.09, 0.47)]
            Part('beak', 'x', V, orient(V, [[0, 1, 2], [0, 1, 3], [1, 2, 3], [2, 0, 3]]), ORG)

    return f


def wing():
    """hangs down from its own shoulder"""
    loft(
        'wing',
        'x',
        [(0, 0, 0, 0, 0), (0, 0, -0.03, 0.10, 0.07), (0, 0, 0.30, 0.13, 0.055), (0, 0, 0.60, 0.07, 0.035), (0, 0, 0.66, 0, 0)],
        NAVY,
        7,
        M=Matrix.Rotation(pi / 2, 4, 'X'),
    )


def flake():
    """a snowflake: six arms"""
    for i in range(3):
        M = Matrix.Rotation(i * pi / 3, 4, 'Z')
        for z in (-1, 1):
            flat('arm', 'x', rect3(0, 0, 0.36, 0.05), WHITE, (0, 0, z), M)
        for s in (-1, 1):
            for z in (-1, 1):
                flat('tip', 'x', [(s * 0.10, 0.02, 0), (s * 0.15, 0.08, 0), (s * 0.175, 0.055, 0), (s * 0.125, -0.005, 0)], WHITE, (0, 0, z), M)


def rect3(x, y, w, h):
    return [(a, b, 0) for a, b in rect(x, y, w, h)]


def puff():
    """a piece of cold wind"""
    V = [(-0.5, 0, 0), (-0.2, 0.05, 0), (0.5, 0.02, 0), (0.5, -0.02, 0), (-0.2, -0.05, 0)]
    for z in (-1, 1):
        flat('wind', 'x', V, '#DFF4FF', (0, 0, z))
    V = [(-0.5, 0, 0), (-0.2, 0, 0.05), (0.5, 0, 0.02), (0.5, 0, -0.02), (-0.2, 0, -0.05)]
    for y in (-1, 1):
        flat('wind', 'x', V, '#DFF4FF', (0, y, 0))


def build():
    node('Body', (0, 0, 0), body)
    node('Inside', (0, 0, 0), inside, glow=True)
    node('Food', (0, 0, 0), food)
    node('Door', HINGE, door)
    node('Bulb', (0, 0, 0), light, glow=True)
    node('Penguin', (0, 0, 0), penguin)
    node('Beak', (0, 0, 0), beak(False), parent='Penguin', shade=0)
    node('Blow', (0, 0, 0), beak(True), parent='Penguin', shade=0)
    node('WingL', (0, 0, 0), wing, parent='Penguin', shade=0.2)
    node('WingR', (0, 0, 0), wing, parent='Penguin', shade=0.2)
    node('Flake', (0, 0, 0), flake, glow=True)
    node('Wind', (0, 0, 0), puff, glow=True)
