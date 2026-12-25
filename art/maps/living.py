"""Living room. Every solid sits on the collider the game places in buildLivingRoom."""

from kit import *

LIGHT = dict(
    background=WALL,  # seen for a moment before the room is drawn
    windows=[dict(wall='L', at=3.5)],
    preview=dict(pos=(12.4, 9.0, 7.6), look=(-2.6, 0.6, -3.4), fov=58),  # camera of the loading screen
)
BLEND = 'room.blend'  # the others are called <key>.blend
CHECKED = {  # colliders the model can't match, by their number in living.json
    0: 'window opening',
    1: 'curtain, the rod is a little higher',
    2: 'curtain',
    5: 'plant',
    6: 'ceiling lamp',
    43: 'the gap behind the TV',
    52: 'sneaker',
    57: 'sneaker',
    72: 'ball',
}


def walls():
    # back wall: the two frames the game already collides with
    pic(
        'B',
        -1.5,
        6.4,
        2.4,
        1.7,
        '#8FD3E8',
        [
            (ngon(0.65, 0.42, 0.24, 8), YEL),
            ([(-1.2, -0.85), (-1.2, -0.1), (-0.55, 0.35), (0.15, -0.3), (0.15, -0.85)], '#7FC58A'),
            ([(-0.6, -0.85), (0.35, 0.05), (1.2, -0.35), (1.2, -0.85)], GREEN),
        ],
    )
    pic('B', 2.2, 6.6, 1.5, 2.1, '#F7D6C0', [(rect(0, -0.32, 0.86, 0.86), RED), (rect(0, 0.42, 0.52, 0.52), YEL), (rect(0, 0.86, 0.2, 0.2), SOFA)])
    M = wallM('B', 0.35)
    box('hole', R, 0, 0, 0.09, 0.62, 0.42, 0.18, SKIRT, 0.05, M=M)
    flat(
        'hole',
        R,
        [(-0.2, 0.0, 0.188), (0.2, 0.0, 0.188), (0.2, 0.22, 0.188), (0.1, 0.34, 0.188), (-0.1, 0.34, 0.188), (-0.2, 0.22, 0.188)],
        '#3A2430',
        (0, 0, 1),
        M,
        uv='wallB',
        bake=False,
    )
    # left wall
    pic(
        'L',
        -3.4,
        5.9,
        1.7,
        2.2,
        '#FCE3B4',
        [
            ([(-0.85, -1.1), (-0.85, -0.5), (0, -0.1), (0.85, -0.6), (0.85, -1.1)], SOFA),
            (ngon(0, 0.35, 0.42, 10), ORG),
            ([(-0.85, -1.1), (0.1, -0.75), (0.85, -0.95), (0.85, -1.1)], SOFAD),
        ],
    )
    pic(
        'L',
        -6.6,
        6.2,
        2.3,
        1.6,
        '#BFE3D9',
        [
            (ngon(-0.1, 0, 0.52, 6, 0, 0.62), YEL),
            ([(0.32, 0), (0.78, 0.34), (0.78, -0.34)], YELD),
            (ngon(-0.36, 0.08, 0.055, 6), NAVY),
            (rect(0.8, 0.55, 0.12, 0.12), WHITE),
            (rect(0.62, 0.68, 0.08, 0.08), WHITE),
        ],
        fc=OAK,
    )
    # right wall: clock, growth chart, picture, giant socket
    M = wallM('R', -1.4, 6.35)
    c = lathe('clock', R, 0, 0, 0, [(1.08, 0), (1.08, 0.07), (0.98, 0.12)], SOFA, 14, M=M, axis='z', caps=(False, True))
    f = lambda pts, col, z: flat('clk', R, [(x, y, 0.12 + z) for x, y in pts], col, (0, 0, 1), M, uv=c, bake=False)
    f(ngon(0, 0, 0.86, 14, pi / 14), CREAM, 0.006)
    for i in range(12):
        a = i * pi / 6
        l = 0.15 if i % 3 == 0 else 0.08
        w = 0.035
        p = lambda d, s: (d * math.sin(a) + s * w * math.cos(a), d * math.cos(a) - s * w * math.sin(a))
        f([p(0.78 - l, -1), p(0.78 - l, 1), p(0.78, 1), p(0.78, -1)], NAVY, 0.012)
    for a, l, w, col, z in (
        (math.radians(305), 0.46, 0.05, NAVY, 0.018),
        (math.radians(62), 0.68, 0.035, NAVY, 0.023),
        (math.radians(200), 0.62, 0.016, RED, 0.028),
    ):
        p = lambda d, s: (d * math.sin(a) + s * w * math.cos(a), d * math.cos(a) - s * w * math.sin(a))
        f([p(-0.1, -1), p(-0.1, 1), p(l, 0.6), p(l, -0.6)], col, z)
    f(ngon(0, 0, 0.085, 8), RED, 0.033)
    M = wallM('R', 2.9, 0)
    b = box('chart', R, 0, 2.95, 0.03, 1.05, 5.35, 0.06, CREAM, 0.02, M=M)
    f = lambda pts, col, z=0.006: flat('ch', R, [(x, y, 0.06 + z) for x, y in pts], col, (0, 0, 1), M, uv=b, bake=False)
    for i in range(10):
        f(rect(-0.36, 3.3 + i * 0.5, 0.22 if i % 2 else 0.34, 0.07), NAVY)
    for y, c, s in ((3.75, GREEN, 0.30), (4.65, YEL, 0.36), (5.6, SOFA, 0.42), (6.65, ORG, 0.48), (7.65, PURP, 0.40)):
        f(ngon(0.17, y, s * 0.62, 6, 0.3 if c != YEL else 0), c)
        f([(0.17 - s * 0.30, y + s * 0.5), (0.17 - s * 0.42, y + s * 0.98), (0.17 - 0.02, y + s * 0.6)], c, 0.007)
        f([(0.17 + s * 0.30, y + s * 0.5), (0.17 + s * 0.42, y + s * 0.98), (0.17 + 0.02, y + s * 0.6)], c, 0.007)
        f(ngon(0.17 - s * 0.2, y + 0.05 * s, 0.035, 5), NAVY, 0.012)
        f(ngon(0.17 + s * 0.2, y + 0.05 * s, 0.035, 5), NAVY, 0.012)
    pic(
        'R',
        6.3,
        5.9,
        2.7,
        1.9,
        '#C9B6EE',
        [
            ([(-1.35, -0.95), (-1.35, -0.2), (-0.6, 0.5), (0.05, -0.15), (0.5, 0.25), (1.35, -0.55), (1.35, -0.95)], PURP),
            ([(-0.86, 0.26), (-0.6, 0.5), (-0.34, 0.24), (-0.6, 0.16)], WHITE),
            (ngon(0.85, 0.5, 0.25, 8), CREAM),
            ([(-1.35, -0.95), (-1.35, -0.65), (1.35, -0.75), (1.35, -0.95)], '#5B3FA0'),
        ],
        fc=OAK,
    )
    M = wallM('R', -2.9, 0.85)
    b = box('sock', R, 0, 0, 0.075, 0.62, 0.62, 0.05, WHITE, 0.02, M=M)
    [flat('sk', R, [(x + s * 0.1, y + 0.31, 0.106) for x, y in ngon(0, 0, 0.05, 6)], NAVY, (0, 0, 1), M, uv=b, bake=False) for s in (-1, 1)]
    # TV wall: door, poster, bunting, light switch
    door('F', -8.6)
    M = wallM('F', -6.1, 3.7)
    b = box('sw', S, 0, 0, 0.03, 0.42, 0.62, 0.06, WHITE, 0.02, M=M)
    flat('swt', S, [(x, y + 0.31, 0.068) for x, y in rect(0, 0.03, 0.17, 0.3)], CREAM2, (0, 0, 1), M, uv=b, bake=False)
    pic(
        'F',
        8.3,
        5.7,
        3.3,
        2.3,
        '#FFD9A0',
        [
            (ngon(0.9, 0.55, 0.34, 9), RED),
            ([(-1.65, -1.15), (-1.65, -0.1), (-1.0, 0.45), (-0.3, -0.2), (0.2, -1.15)], SOFA),
            ([(-0.7, -1.15), (0.25, 0.3), (1.1, -0.6), (1.65, -0.25), (1.65, -1.15)], BLU),
            ([(0.02, -0.05), (0.25, 0.3), (0.47, 0.07), (0.25, -0.03)], WHITE),
            ([(-1.65, -1.15), (-1.65, -0.8), (0.2, -0.7), (1.65, -0.95), (1.65, -1.15)], NAVY),
        ],
    )
    M = wallM('F')
    N = 13
    cols = [RED, YEL, SOFA, ORG, PURP, GREEN, BLU]
    cur = lambda x: 8.75 - 1.0 * (1 - (x / 6.4) ** 2)
    for i in range(N):
        a = -6.2 + 12.4 * i / N
        b_ = a + 12.4 / N
        m_ = (a + b_) / 2
        flat(
            'flag',
            S,
            [(a + 0.10, cur(a + 0.1) - 0.02, 0.05), (b_ - 0.10, cur(b_ - 0.1) - 0.02, 0.05), (m_, cur(m_) - 0.95, 0.03)],
            cols[i % 7],
            (0, 0, 1),
            M,
            uv='wallF',
            bake=False,
        )
        flat(
            'rope',
            S,
            [(a, cur(a) - 0.03, 0.045), (b_, cur(b_) - 0.03, 0.045), (b_, cur(b_) + 0.025, 0.045), (a, cur(a) + 0.025, 0.045)],
            CREAM,
            (0, 0, 1),
            M,
            uv='wallF',
            bake=False,
        )


def sofa(x, c, cd, n, p1, p2, bv=0.16):
    z = -8.4
    w = 6.5 / n
    box('sbase', R, x, 0.1, z - 0.02, 6.54, 1.4, 2.84, cd, 0.08)
    for i in range(n):
        u = x + (i - (n - 1) / 2) * w
        box('seat', R, u, 1.36, -7.92, w - 0.03, 0.46, 2.08, c, (0.13, 0.12, 0.13), dens=1.1)
        box('back', R, u, 1.6, -9.39, w - 0.03, 1.82, 0.98, c, (0.17, 0.17, 0.17), dens=1.1)
    for s in (-1, 1):
        box('arm', R, x + s * 3.6, 0.1, z + 0.02, 0.74, 2.52, 3.0, cd, (bv, bv, bv), dens=1.1)
        for t in (-1, 1):
            lathe('foot', R, x + s * 3.55, 0, z + t * 1.2, [(0.12, 0), (0.16, 0.13)], WOODD, 6, caps=(False, False))
    for u, cc, r in ((-1.5, p1, 0.05), (1.5, p2, -0.045)):
        q = box('pillow', R, x + u, 1.78, -8.72, 1.56, 0.82, 0.74, cc, (0.20, 0.16, 0.22), roll=r, yaw=r * 1.4, dens=1.2)
        e = cd if cc in (CREAM,) else CREAM
        f = lambda p, k: flat('pat', R, [(a, 0.41 + b, 0.37 + k) for a, b in p], e, (0, 0, 1), q.M, uv=q, bake=False)
        if u < 0:
            f(rect(0, 0.12, 1.12, 0.07), 0.006)
            f(rect(0, -0.12, 1.12, 0.07), 0.006)
        else:
            [f([(d, -0.15), (d + 0.13, 0), (d, 0.15), (d - 0.13, 0)], 0.006) for d in (-0.36, 0, 0.36)]


def blanket():
    """a striped throw that follows the arm of the blue sofa"""
    pr = [(4.03, 1.30), (4.03, 2.42), (4.23, 2.62), (4.57, 2.62), (4.77, 2.42), (4.77, 1.86)]
    th = 0.035
    nm = []
    for i in range(len(pr)):
        a = Vector(pr[max(0, i - 1)])
        b = Vector(pr[min(len(pr) - 1, i + 1)])
        d = (b - a).normalized()
        nm.append((-d.y, d.x))
    out = [(p[0] + n[0] * th, p[1] + n[1] * th) for p, n in zip(pr, nm)]
    cols = [CREAM, ORG, CREAM, RED, CREAM]
    z0 = -8.62
    for k, c in enumerate(cols):
        a = z0 + k * 0.28
        b = a + 0.28
        for i in range(len(pr) - 1):
            q = [(*out[i], a), (*out[i], b), (*out[i + 1], b), (*out[i + 1], a)]
            m = Vector(nm[i]) + Vector(nm[i + 1])
            flat('blk', R, q, c, (m.x, m.y, 0))
            if k in (0, 4):
                z, sg = (a, -1) if k == 0 else (b, 1)
                flat('blk', R, [(*pr[i], z), (*out[i], z), (*out[i + 1], z), (*pr[i + 1], z)], c, (0, 0, sg))
        for i in (0, len(pr) - 1):
            flat('blk', R, [(*pr[i], a), (*out[i], a), (*out[i], b), (*pr[i], b)], c, (0, -1, 0))


def chair():
    x = 12.3
    box('cb', R, x, 0, -5.5, 1.36, 0.36, 1.8, OAK, 0.06)
    box('cbp', R, x, 0.32, -5.5, 1.26, 0.58, 1.68, PURP, (0.13, 0.13, 0.13), dens=1.1)
    box('cs', R, x, 0, -7.22, 1.36, 1.75, 0.30, OAK, 0.06)
    box('csp', R, x, 0.12, -6.94, 1.2, 1.5, 0.26, PURP, (0.12, 0.12, 0.1), dens=1.1)
    for lx in (11.95, 12.80):
        for y in (0.25, 1.35):
            box('cl', R, lx, y, -7.76, 0.17, 0.17, 0.84, OAKD, 0.03)
    for lx in (11.80, 12.80):
        box('cr', R, lx, 0.3, -6.6, 0.16, 0.2, 0.6, OAKD, 0.03)


def poufs():
    box('pouf', R, -12.32, 0, -5.6, 1.32, 0.9, 1.48, YEL, (0.2, 0.18, 0.2), dens=1.1)
    box('poufb', R, -12.32, 0.40, -5.6, 1.35, 0.09, 1.51, YELD, (0.2, 0.02, 0.2))
    box('tpouf', R, -12.475, 0, -7.7, 1.0, 1.76, 1.46, GREEN, (0.08, 0.06, 0.08), dens=1.1)
    box('tpoufc', R, -12.475, 1.71, -7.7, 1.02, 0.18, 1.56, GREEND, (0.07, 0.06, 0.07), dens=1.1)
    box('tpoufb', R, -12.475, 0.82, -7.7, 1.025, 0.12, 1.485, CREAM, (0.08, 0.02, 0.08))


def table():
    t = box('ttop', R, 0, 1.7, -1.5, 6.5, 0.2, 3.6, WOOD, 0.05, dens=1.1)
    for a in (-1, 1):
        for b in (-1, 1):
            box('tleg', R, a * 2.9, 0, -1.5 + b * 1.45, 0.40, 1.72, 0.40, WOODD, 0.06, taper=(1.22, 1.22))
    s = lambda x, z, w, d, c, y: flat('runner', R, [(p, 1.9 + y, q - 1.5) for p, q in rect(x, z, w, d)], c, (0, 1, 0), uv=t, bake=False)
    s(0, 0, 5.7, 1.15, CREAM, 0.006)
    [s(0, q, 5.7, 0.11, SOFA, 0.010) for q in (-0.40, 0.40)]
    [s(q, 0, 0.13, 1.15, YEL, 0.012) for q in (-2.62, 2.62)]


def tv():
    x = 0
    z = 8.9
    O = OAK
    box('tb', R, 0, 1.5, z, 7.0, 0.2, 1.7, WOOD, 0.05, dens=1.1)
    box('tb', R, 0, 0.22, z + 0.02, 6.9, 0.2, 1.62, O, 0.03)
    for q in (-3.36, -1.16, 1.16, 3.36):
        box('tw', R, q, 0.4, z + 0.03, 0.18 if abs(q) < 2 else 0.22, 1.12, 1.6, O, 0.02)
    box('tbk', R, 0, 0.4, 9.62, 6.8, 1.12, 0.1, OAKD, 0)
    for q in (-3.1, 3.1):
        for t in (-0.6, 0.6):
            box('tf', R, q, 0, z + t, 0.3, 0.24, 0.3, WOODD, 0.04, taper=(1.15, 1.15))
    for s in (-1, 1):
        f = box('td', R, s * 2.27, 0.44, 8.16, 2.02, 1.04, 0.14, CREAM, 0.05, dens=1.1)
        (
            lathe('tk', R, s * 1.5, 0.96, 8.10, [(0.05, 0), (0.05, 0.05), (0.10, 0.09), (0.10, 0.14), (0.05, 0.17)], YEL, 8, M=None, axis='z')
            if False
            else None
        )
        lathe(
            'tk',
            R,
            0,
            0,
            0,
            [(0.05, 0), (0.05, 0.04), (0.10, 0.07), (0.10, 0.12), (0.05, 0.15)],
            YEL,
            8,
            M=T(s * 1.5, 0.96, 8.09, yaw=pi),
            axis='z',
            caps=(False, True),
        )
    box('con', R, -0.35, 0.42, 8.75, 0.95, 0.26, 0.75, NAVY, 0.04)
    flat('conl', R, [(-0.62, 0.52, 8.368), (-0.52, 0.52, 8.368), (-0.52, 0.60, 8.368), (-0.62, 0.60, 8.368)], YEL, (0, 0, -1), uv=None, bake=False)
    [box('game', R, 0.42 + i * 0.13, 0.42, 8.85, 0.11, 0.78 - 0.05 * i, 0.62, c, 0.015) for i, c in enumerate((RED, SOFA, YEL, PURP))]
    box('tvst', R, 0, 1.7, z + 0.3, 2.3, 0.07, 0.8, NAVY, 0.03)
    box('tvn', R, 0, 1.76, 9.36, 0.8, 0.14, 0.16, NAVY, 0)
    box('tvb', R, 0, 1.86, 9.31, 5.2, 2.89, 0.27, '#2C3657', 0.07, dens=1.1)
    M = T(0, 3.32, 9.17, yaw=pi)
    g = lambda pts, c, zz: flat('scr', G, [(a, b, zz) for a, b in pts], c, (0, 0, 1), M, bake=False)
    g(rect(0, 0, 4.86, 2.52), '#2C7FBF', 0.010)
    g([(-2.43, -1.26), (2.43, -1.26), (2.43, -0.72), (1.2, -0.9), (-0.2, -0.62), (-1.4, -0.86), (-2.43, -0.6)], '#F0CF8A', 0.016)
    for q, h in ((-1.95, 0.9), (-1.7, 0.6), (1.9, 1.0), (2.15, 0.65)):
        g([(q - 0.1, -1.0), (q + 0.1, -1.0), (q + 0.13, -1.0 + h * 0.6), (q, -1.0 + h), (q - 0.13, -1.0 + h * 0.5)], '#3BA874', 0.020)
    g(ngon(-0.15, 0.18, 0.78, 8, pi / 8, 0.72), '#FFC83D', 0.024)
    g([(0.46, 0.18), (1.12, 0.66), (1.0, 0.18), (1.12, -0.32)], '#FF9A45', 0.022)
    g([(-0.3, 0.70), (0.1, 1.0), (0.28, 0.62)], '#FF9A45', 0.021)
    g(ngon(-0.52, 0.32, 0.13, 8), '#FFFFFF', 0.030)
    g(ngon(-0.55, 0.32, 0.065, 6), '#22304F', 0.034)
    for a, b, r in ((-1.25, 0.35, 0.10), (-1.42, 0.66, 0.07), (-1.2, 0.92, 0.05)):
        g(ngon(a, b, r, 7), '#BFE9FF', 0.026)


def ball():
    n = 5
    prof = [(0, -0.775)] + [(0.775 * math.cos(a), 0.775 * math.sin(a)) for a in [(-90 + 180 * i / 6) * pi / 180 for i in range(1, 6)]] + [(0, 0.775)]
    cs = [PURP, CREAM, YEL, PURP, CREAM, SOFA]
    lathe('ball', R, -5.5, 0.765, 4.5, prof, None, 12, phase=0, M=None, colf=lambda q, i: cs[i // 2], dens=1.1)
    PARTS[-1].M = T(-5.5, 0.772, 4.5) @ Matrix.Rotation(0.5, 4, 'X') @ Matrix.Rotation(0.35, 4, 'Z')


def rug():
    n = 28
    ph = 0
    rings = [(5.2, 4.5, '#F6E3C0'), (4.5, 3.7, RED), (3.7, 2.6, '#F6E3C0'), (2.6, 0, YEL)]
    V = []
    F = []
    C = []
    y = 0.014

    def ring(r, yy):
        b = len(V)
        V.extend([(r * math.cos(2 * pi * i / n), yy, r * math.sin(2 * pi * i / n)) for i in range(n)])
        return b

    o = ring(5.23, 0)
    a = ring(5.2, y)
    F += [[o + i, o + (i + 1) % n, a + (i + 1) % n, a + i] for i in range(n)]
    C += [CREAM2] * n
    for r0, r1, c in rings:
        a = ring(r0, y)
        if r1:
            b = ring(r1, y)
            F += [[a + i, a + (i + 1) % n, b + (i + 1) % n, b + i] for i in range(n)]
            C += [c] * n
        else:
            F.append(list(range(a, a + n)))
            C.append(c)
    P = Part('rug', R, V, F, C, T(0, 0, -1))
    P.F = [f if (P.V[f[1]] - P.V[f[0]]).cross(P.V[f[2]] - P.V[f[0]]).y > 0 or i < n and False else f[::-1] for i, f in enumerate(P.F)]


# ---------- Free Play extras ----------
def sneaker(x, z, c, cd):
    M = T(x, 0, z)
    K = dict(M=M, dens=1.2)  # toe points to +z
    box('sole', E, 0, 0, 0, 1.1, 0.3, 2.32, CREAM, (0.16, 0.07, 0.18), **K)
    box('soleb', E, 0, 0.105, 0, 1.125, 0.07, 2.345, c, (0.16, 0.02, 0.18), **K)
    sec = [
        (-1.12, 0.37, 0.80),
        (-1.02, 0.46, 0.90),
        (-0.42, 0.475, 0.90),
        (-0.18, 0.47, 0.775),
        (0.12, 0.47, 0.75),
        (0.72, 0.485, 0.75),
        (1.02, 0.465, 0.70),
        (1.14, 0.38, 0.56),
    ]
    V = []
    F = []
    C = []
    n = 8
    for zz, hw, t in sec:
        m = 0.26 + (t - 0.26) * 0.62
        V += [
            (hw, 0.26, zz),
            (hw, m, zz),
            (hw - 0.10, t - 0.035, zz),
            (hw - 0.24, t, zz),
            (-hw + 0.24, t, zz),
            (-hw + 0.10, t - 0.035, zz),
            (-hw, m, zz),
            (-hw, 0.26, zz),
        ]
    for k in range(len(sec) - 1):
        for i in range(n - 1):
            F.append([k * n + i, k * n + i + 1, k * n + n + i + 1, k * n + n + i])
            C.append(CREAM if k >= 5 else (cd if k == 0 and i in (2, 3, 4) else c))
    F += [[i for i in range(n)], [(len(sec) - 1) * n + i for i in range(n)]]
    C += [cd, CREAM]
    up = Part('upper', E, V, orient(V, F, Vector((0, 0.4, -0.1))), C, **K)
    d = lambda pts, cc, e: flat('dec', E, [(a, 0.90 + e, b) for a, b in pts], cc, (0, 1, 0), M, uv=up, bake=False)
    d([(-0.24, -0.98), (0.24, -0.98), (0.29, -0.86), (0.29, -0.52), (0.22, -0.44), (-0.22, -0.44), (-0.29, -0.52), (-0.29, -0.86)], '#4A2A28', 0.006)
    box('tongue', E, 0, 0.72, -0.36, 0.42, 0.22, 0.10, CREAM, 0.035, **K)
    for i, zz in enumerate((-0.10, 0.13, 0.36)):
        box('lace', E, 0, 0.755, zz, 0.66, 0.05, 0.085, WHITE, 0.02, **K)
    for sg in (-1, 1):
        for zz in (-0.16, 0.12):
            flat(
                'stripe',
                E,
                [(sg * 0.492, 0.335, zz), (sg * 0.492, 0.335, zz + 0.15), (sg * 0.492, 0.565, zz + 0.31), (sg * 0.492, 0.565, zz + 0.16)],
                cd,
                (sg, 0, 0),
                M,
                uv=up,
                bake=False,
            )


def stool(x, c):
    z = 0.6
    box('stop', E, x, 1.67, z, 1.7, 0.18, 1.7, c, (0.12, 0.06, 0.12), dens=1.1)
    for a in (-1, 1):
        for b in (-1, 1):
            box('sleg', E, x + a * 0.61, 0, z + b * 0.61, 0.22, 1.69, 0.22, OAKD, 0.04, taper=(1.25, 1.25))
    for b in (-1, 1):
        box('sbar', E, x, 0.55, z + b * 0.61, 1.05, 0.10, 0.10, OAKD, 0.02)


def build():
    PARTS.clear()

    def go(tag, fn):
        TAG[0] = tag
        fn()

    go('Floor and walls', shell)
    go('Wall things', walls)
    go('Window and curtains', lambda: window('L', 3.5))
    go('Sofa left', lambda: sofa(-8, SOFA, SOFAD, 3, YEL, ORG))
    go('Sofa right', lambda: sofa(8, BLU, BLUD, 2, CREAM, YEL, 0.22))
    go('Blanket', blanket)
    go('Fallen chair', chair)
    go('Poufs', poufs)
    go('Coffee table', table)
    go(
        'Ottoman',
        lambda: (
            box('ott', R, 4.2, 0, -0.6, 1.6, 0.95, 1.2, SOFA, (0.17, 0.16, 0.17), dens=1.1),
            box('ottb', R, 4.2, 0.44, -0.6, 1.63, 0.08, 1.23, SOFAD, (0.17, 0.02, 0.17)),
        ),
    )
    go(
        'Books table',
        lambda: (
            book(-4.2, 0, -0.6, 1.9, 0.5, 1.4, PURP, 0.06),
            book(-4.3, 0.5, -0.68, 1.7, 0.45, 1.25, GREEN, -0.07, [(rect(0, 0, 1.1, 0.62), CREAM), (rect(0, 0.0, 0.8, 0.12), GREEND)]),
        ),
    )
    go(
        'Books TV',
        lambda: (
            book(4.6, 0, 7.6, 2.2, 0.85, 1.5, BLU, -0.04, [(rect(0, 0, 1.5, 0.85), CREAM), (ngon(0, 0, 0.26, 6), RED)]),
            book(-4.6, 0, 7.6, 2.2, 0.85, 1.5, YEL, 0.05, [(rect(0, -0.25, 1.5, 0.2), NAVY), (rect(0, 0.12, 1.0, 0.14), NAVY)]),
        ),
    )
    go('TV and cabinet', tv)
    go('Toy ball', ball)
    go('Plant', lambda: plant(11.8, 8.6))
    go('Ceiling lamp', lamp)
    go('Rug', rug)
    go('Sneaker right', lambda: sneaker(8.5, 3.5, RED, YEL))
    go('Sneaker left', lambda: sneaker(-8.5, 3.5, BLU, CREAM))
    go('Stool right', lambda: stool(10.5, OAK))
    go('Stool left', lambda: stool(-10.5, OAK))
    return PARTS
