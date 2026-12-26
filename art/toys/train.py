"""A toy train on its track. Zero is the floor in the middle of the track. The cars are drawn around their own middle and
drive towards z; the shape of the track is the same in public/js/toys/train.js."""

from kit import *
from build_toy import node

R, L = 2.0, 0.9  # the two bends, and half of each straight piece
STEEL, TIE, DARK = '#AEB8C9', '#A9683A', '#2E3550'


def along(s):
    """place and direction after s metres: up the right side, around the far bend, down the left side, around the near one"""
    s %= 4 * L + 2 * pi * R
    if s < 2 * L:
        return R, L - s, pi
    s -= 2 * L
    if s < pi * R:
        a = s / R
        return R * math.cos(a), -L - R * math.sin(a), pi + a
    s -= pi * R
    if s < 2 * L:
        return -R, -L + s, 0
    a = (s - 2 * L) / R
    return -R * math.cos(a), L + R * math.sin(a), a


def track():
    full = 4 * L + 2 * pi * R
    n = 30
    for i in range(n):
        x, z, a = along(full * (i + 0.5) / n)
        box('tie', 'x', x, 0, z, 0.98, 0.055, 0.20, TIE if i % 2 else WOODD, 0, yaw=a)
    m = 36
    for d in (-0.29, 0.29):
        P = []
        for i in range(m):
            x, z, a = along(full * i / m)
            P.append((x + d * math.cos(a), z - d * math.sin(a), a))
        V, F = [], []
        for x, z, a in P:
            for e, y in ((-0.045, 0.055), (-0.045, 0.125), (0.045, 0.125), (0.045, 0.055)):
                V.append((x + e * math.cos(a), y, z - e * math.sin(a)))
        for i in range(m):
            j = (i + 1) % m
            for k in range(3):
                F.append([i * 4 + k, i * 4 + k + 1, j * 4 + k + 1, j * 4 + k])
        out = []
        for f in F:  # each face away from the middle of its own rail
            c = sum((Vector(V[i]) for i in f), Vector()) / 4
            i = f[0] // 4
            mid = (Vector((P[i][0], 0.08, P[i][1])) + Vector((P[(i + 1) % m][0], 0.08, P[(i + 1) % m][1]))) / 2
            q = (Vector(V[f[1]]) - Vector(V[f[0]])).cross(Vector(V[f[2]]) - Vector(V[f[0]]))
            out.append(f if q.dot(c - mid) > 0 else f[::-1])
        Part('rail', 'x', V, out, STEEL)


def wheels(zs, r=0.19, col=YEL):
    for z in zs:
        for s in (-1, 1):
            lathe('wheel', 'x', s * 0.29 - 0.05, 0.125 + r, z, [(r, 0), (r, 0.10)], DARK, 10, axis='x')
            lathe('hub', 'x', s * 0.36 - 0.02 + (0 if s > 0 else -0.02), 0.125 + r, z, [(r * 0.55, 0), (r * 0.55, 0.05)], col, 8, axis='x')
        lathe('axle', 'x', -0.26, 0.125 + r, z, [(0.04, 0), (0.04, 0.52)], STEEL, 6, axis='x', caps=(False, False))


def engine():
    wheels((-0.42, 0.02, 0.42))
    box('frame', 'x', 0, 0.36, 0, 0.62, 0.12, 1.42, DARK, 0.03)
    lathe(
        'boiler',
        'x',
        0,
        0.74,
        -0.12,
        [(0.30, 0), (0.32, 0.03), (0.32, 0.68), (0.27, 0.74)],
        None,
        12,
        axis='z',
        phase=pi / 12,
        colf=lambda q, i: DARK if q >= 2 else RED,
    )
    for z in (0.08, 0.40):
        lathe('band', 'x', 0, 0.74, z, [(0.32, 0), (0.338, 0.01), (0.338, 0.07), (0.32, 0.08)], YEL, 12, axis='z', phase=pi / 12, caps=(False, False))
    # a face on the front
    f = lambda pts, c, d: flat('face', 'x', [(a, b + 0.74, 0.625 + d) for a, b in pts], c, (0, 0, 1))
    f(ngon(0, 0, 0.255, 12, pi / 12), CREAM, 0.0)
    for s in (-1, 1):
        f(ngon(s * 0.095, 0.055, 0.045, 8, 0, 1.35), '#1B2036', 0.006)
        f(ngon(s * 0.165, -0.045, 0.036, 7), '#F58A7A', 0.006)
    arc = [(-0.09, -0.05), (-0.045, -0.105), (0.045, -0.105), (0.09, -0.05)]
    top = [(-0.09, -0.03), (-0.04, -0.06), (0.04, -0.06), (0.09, -0.03)]
    for i in range(3):
        f([arc[i], arc[i + 1], top[i + 1], top[i]], '#7A2436', 0.006)
    # chimney, dome, lamp
    lathe('chimney', 'x', 0, 1.02, 0.36, [(0.085, 0), (0.085, 0.24), (0.17, 0.42), (0.17, 0.48)], DARK, 9, caps=(False, False))
    lathe('chim2', 'x', 0, 1.40, 0.36, [(0.178, 0), (0.178, 0.06)], YEL, 9, caps=(False, False))
    lathe('soot', 'x', 0, 1.47, 0.36, [(0.165, 0), (0, 0.001)], '#15131C', 9, caps=(False, False))
    lathe('dome', 'x', 0, 1.02, 0.02, [(0.13, 0), (0.13, 0.08), (0.08, 0.15), (0, 0.17)], YEL, 8, caps=(False, False))
    # the cab
    box('cab', 'x', 0, 0.46, -0.44, 0.72, 0.86, 0.54, BLU, 0.04)
    for s in (-1, 1):
        flat('window', 'x', [(s * 0.363, b, a) for a, b in rect(-0.44, 1.08, 0.30, 0.26)], '#FFE9A8', (s, 0, 0))
    for x in (-0.19, 0.19):
        flat('window', 'x', [(a, b, -0.167) for a, b in rect(x, 1.17, 0.18, 0.17)], '#FFE9A8', (0, 0, 1))
    box('roof', 'x', 0, 1.31, -0.44, 0.88, 0.09, 0.72, YEL, 0.035)
    # the plough
    V = [(-0.36, 0.14, 0.66), (0.36, 0.14, 0.66), (-0.30, 0.42, 0.66), (0.30, 0.42, 0.66), (0, 0.13, 0.94), (0, 0.32, 0.76)]
    Part('plough', 'x', V, orient(V, [[0, 4, 5, 2], [1, 4, 5, 3], [0, 1, 4], [2, 3, 5], [0, 1, 3, 2]], Vector((0, 0.25, 0.70))), YEL)
    box('hook', 'x', 0, 0.38, -0.80, 0.08, 0.05, 0.22, STEEL, 0)


def rod():
    """joins the wheels; the game lets it go round"""
    for s in (-1, 1):
        box('rod', 'x', s * 0.415, -0.03, 0, 0.04, 0.06, 0.96, STEEL, 0.008)


def wagon(kind):
    def f():
        wheels((-0.28, 0.28), 0.17, RED if kind else YEL)
        c, c2 = ((GREEN, GREEND), (PURP, '#6A4DB0'))[kind]
        box('frame', 'x', 0, 0.34, 0, 0.60, 0.10, 0.98, DARK, 0.03)
        box('hook', 'x', 0, 0.38, -0.56, 0.08, 0.05, 0.20, STEEL, 0)
        for s in (-1, 1):
            box('side', 'x', s * 0.39, 0.44, 0, 0.09, 0.36, 0.98, c, 0.03)
            box('end', 'x', 0, 0.44, s * 0.45, 0.70, 0.36, 0.09, c2, 0.03)
        if kind:  # a present, tied with a ribbon
            box('gift', 'x', 0, 0.44, 0, 0.66, 0.42, 0.76, YEL, 0.03)
            box('ribbon', 'x', 0, 0.435, 0, 0.14, 0.435, 0.775, RED, 0.01)
            box('ribbon', 'x', 0, 0.435, 0, 0.675, 0.435, 0.14, RED, 0.01)
            for s in (-1, 1):
                V = [(0, 0.865, 0), (s * 0.20, 0.99, 0.09), (s * 0.24, 0.90, 0), (s * 0.20, 0.99, -0.09)]
                Part('bow', 'x', V, orient(V, [[0, 1, 2], [0, 2, 3], [0, 1, 3], [1, 2, 3]]), RED)
        else:  # letter blocks
            for x, z, y, col, yaw in (
                (-0.17, 0.20, 0.44, RED, 0.1),
                (0.17, 0.18, 0.44, BLU, -0.15),
                (-0.15, -0.20, 0.44, YEL, 0.2),
                (0.18, -0.19, 0.44, ORG, 0.0),
            ):
                box('block', 'x', x, y, z, 0.32, 0.38, 0.32, col, 0.025, yaw=yaw)
                flat('plate', 'x', [(a, 0.193 * 2 + 0.44 - 0.003, b) for a, b in ngon(x, z, 0.10, 8)], CREAM, (0, 1, 0))

    return f


def puff():
    """steam, drawn without light: darker below, and never quite white, so it shows in front of a bright wall"""
    p = blob(0, 0, 0, 0.30, 0.9, WHITE, 3)
    up = [(p.V[f[1]] - p.V[f[0]]).cross(p.V[f[2]] - p.V[f[0]]).normalized().y for f in p.F]
    p.C = ['#EFF3FA' if y > 0.45 else '#DDE5F0' if y > -0.1 else '#C9D4E4' if y > -0.6 else '#B5C3D8' for y in up]


def build():
    node('Track', (0, 0, 0), track)
    node('Engine', (0, 0, 0), engine)
    node('Rod', (0, 0, 0), rod, parent='Engine', shade=0)
    node('WagonA', (0, 0, 0), wagon(0))
    node('WagonB', (0, 0, 0), wagon(1))
    node('Puff', (0, 0, 0), puff, glow=True)
