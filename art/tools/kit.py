"""What the rooms share: the palette of the approved look, floors, walls, frames, windows, doors, lamps, books, plants.
Coordinates are the game's: x right, y up, z towards the front wall. The room is always 26 x 20 and 10 high.

Every part belongs to one of four groups:
  Shell      floor, walls, ceiling and whatever hangs on a wall the sun comes through: casts no shadow
  Room       everything solid
  RoomExtra  the clutter that exists only in Free Play and 2 vs 2 (extra: true in the game)
  RoomGlow   unlit: the sky outside, screens, bulbs
"""

from geo import *

W, D, H = 26, 20, 10
pi = math.pi
WALL = '#F2C48D'
WALL2 = '#EDB87E'
PANEL = '#E58F5B'
PANEL2 = '#DB8651'
BAT = '#D67E4A'
SKIRT = '#FFF3DC'
FL = ['#C98850', '#BF7D47', '#D2935A', '#B97642']
GAP = '#84502C'
SOFA = '#2FA6A0'
SOFAD = '#24857F'
BLU = '#4B7FD1'
BLUD = '#3963AE'
YEL = '#FFC83D'
YELD = '#EBAA22'
RED = '#EF5B4C'
WOOD = '#A9683A'
WOODD = '#81492A'
OAK = '#D39A5C'
OAKD = '#B67C42'
CREAM = '#FFF1D6'
CREAM2 = '#F1DBB4'
GREEN = '#58B368'
GREEND = '#3F9654'
POT = '#D9693F'
PURP = '#7B5CC4'
NAVY = '#33436B'
ORG = '#FF9A45'
CURT = '#F7B733'
CURTD = '#E9A21F'
WHITE = '#FFFFFF'
S, R, E, G = 'Shell', 'Room', 'RoomExtra', 'RoomGlow'
SUN_WALLS = 'LF'  # build_map.py sets this from the map's LIGHT: the walls the sunlight passes through


def on_wall(k):
    return S if k in SUN_WALLS else R


def wallM(k, u=0, y=0):
    """frame of a wall: local x along it, y up, z out into the room"""
    return {'B': T(u, y, -D / 2), 'F': T(-u, y, D / 2, yaw=pi), 'L': T(-W / 2, y, -u, yaw=pi / 2), 'R': T(W / 2, y, u, yaw=-pi / 2)}[k]


# ---------- floor, walls, ceiling ----------
def slab(x0, x1, z0, z1, col, g=0.013, b=0.026):
    """one plank or tile with a small bevel; the gap around it shows what lies under the floor"""
    a0, a1, c0, c1 = x0 + g, x1 - g, z0 + g, z1 - g
    V = [(a0 + b, 0, c0 + b), (a1 - b, 0, c0 + b), (a1 - b, 0, c1 - b), (a0 + b, 0, c1 - b), (a0, -b, c0), (a1, -b, c0), (a1, -b, c1), (a0, -b, c1)]
    Part(
        'plank',
        S,
        V,
        orient(V, [[0, 1, 2, 3], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], Vector(((a0 + a1) / 2, -1, (c0 + c1) / 2))),
        col,
        uv='floor',
    )


def planks(cols=FL, gap=GAP, n=13, seed=3):
    r = random.Random(seed)
    pw = D / n
    for i in range(n):
        x = -W / 2
        z0 = -D / 2 + pw * i
        while x < W / 2 - 0.01:
            L = min(r.uniform(4, 8), W / 2 - x)
            L = W / 2 - x if W / 2 - x - L < 1.3 else L
            slab(x, x + L, z0, z0 + pw, r.choice(cols))
            x += L
    under(gap)


def tiles(cols=('#D6C09A', '#C4AA80'), gap='#9C8460', nx=13, nz=10):
    """a checkerboard: nx by nz tiles. Keep the colours this dark or darker: the sun turns a brighter floor plain white"""
    w, d = W / nx, D / nz
    for i in range(nx):
        for j in range(nz):
            slab(-W / 2 + i * w, -W / 2 + (i + 1) * w, -D / 2 + j * d, -D / 2 + (j + 1) * d, cols[(i + j) % len(cols)])
    under(gap)


def under(gap):
    flat('sub', S, [(-13, -0.03, -10), (13, -0.03, -10), (13, -0.03, 10), (-13, -0.03, 10)], gap, (0, 1, 0), uv='floor', bake=False)


def shell(floor=planks, wall=(WALL, WALL2), panel=(PANEL, PANEL2), batten=('#DA834F', BAT), trim=SKIRT, ceiling=CREAM):
    """pairs of colours are (back and front walls, left and right walls); panel=None leaves the walls plain down to the skirting"""
    floor()
    flat('ceil', S, [(-13, 10, -10), (13, 10, -10), (13, 10, 10), (-13, 10, 10)], ceiling, (0, -1, 0), uv='ceil')
    for k in 'BFLR':
        s = k in 'LR'
        ln = D if s else W
        M = wallM(k)
        h = ln / 2
        q = lambda n_, y0, y1, z, c, **kw: flat(n_, S, [(-h, y0, z), (h, y0, z), (h, y1, z), (-h, y1, z)], c, (0, 0, 1), M, uv='wall' + k, **kw)
        if panel:
            q('up', 2.68, 9.72, 0, wall[s])
            q('pan', 0.45, 2.5, 0.05, panel[s])
            box('rail', S, 0, 2.5, 0.06, ln, 0.18, 0.12, trim, 0.03, M=M, uv='wall' + k)
        else:
            q('up', 0.45, 9.72, 0, wall[s])
        box('skirt', S, 0, 0, 0.07, ln, 0.45, 0.14, trim, 0.04, M=M, uv='wall' + k)
        box('corn', S, 0, 9.72, 0.12, ln, 0.28, 0.24, trim, (0, 0.12, 0.12), M=M, uv='wall' + k)
        if panel and batten:
            m = round(ln / 2)
            for i in range(m):
                box('bat', S, -h + (i + 0.5) * ln / m, 0.44, 0.035, 0.13, 2.07, 0.05, batten[s], 0, M=M, uv='wall' + k, bake=False)


# ---------- things on a wall ----------
def ngon(cx, cy, r, n, ph=0, sy=1):
    return [(cx + r * math.cos(ph + 2 * pi * i / n), cy + r * sy * math.sin(ph + 2 * pi * i / n)) for i in range(n)]


def rect(x, y, w, h):
    return [(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)]


def pic(k, u, y, w, h, base, shapes, fc=CREAM, dep=0.13):
    """a framed picture on wall k: u along the wall, y the middle; shapes are [(points, colour)] from back to front"""
    M = wallM(k, u, y)
    R = on_wall(k)
    f = box('frame', R, 0, -h / 2 - 0.15, dep / 2, w + 0.3, h + 0.3, dep, fc, 0.035, M=M)
    art = lambda pts, c, z: flat('art', R, [(x, yy, dep + z) for x, yy in pts], c, (0, 0, 1), M, uv=f, bake=False)
    art([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], base, 0.006)
    for i, (pts, c) in enumerate(shapes):
        art([(max(-w / 2, min(w / 2, x)), max(-h / 2, min(h / 2, yy))) for x, yy in pts], c, 0.012 + 0.005 * i)
    return f


def door(k, u, cols=('#5FB0A8', '#4C9A92', '#6BBDB5'), knob=YEL):
    """a big closed door; it is part of the wall, no collider"""
    S = on_wall(k)
    M = wallM(k, u, 0)
    d = box('door', S, 0, 0, 0.085, 2.9, 6.74, 0.17, cols[0], 0, M=M)
    for x, y, w, h in ((-1.57, 0, 0.26, 6.74), (1.57, 0, 0.26, 6.74), (0, 6.74, 3.4, 0.28)):
        box('case', S, x, y, 0.105, w, h, 0.21, SKIRT, 0.04, M=M)
    for y, h in ((0.7, 2.3), (3.6, 2.6)):
        flat('dp', S, [(x, yy, 0.176) for x, yy in rect(0, y + h / 2, 2.1, h)], cols[1], (0, 0, 1), M, uv=d, bake=False)
        flat('dp', S, [(x, yy, 0.181) for x, yy in rect(0, y + h / 2, 1.86, h - 0.24)], cols[2], (0, 0, 1), M, uv=d, bake=False)
    lathe('knob', S, 1.12, 3.3, 0.16, [(0.07, 0), (0.07, 0.09), (0.17, 0.15), (0.17, 0.25), (0.08, 0.31)], knob, 8, M=M, axis='z', caps=(False, True))


def window(k, u, curtain=(CURT, CURTD)):
    """5.5 wide, from 3.1 to 7.3 above the floor, with the hills outside. Put the same wall and u in LIGHT['windows'], so its light comes in"""
    S = on_wall(k)
    M = wallM(k, u, 0)
    CURT, CURTD = curtain
    for y in (3.1, 7.05):
        box('wf', S, 0, y, 0.15, 5.5, 0.25, 0.30, SKIRT, 0.05, M=M)
    for x in (-2.62, 2.62):
        box('wf', S, x, 3.3, 0.15, 0.26, 3.8, 0.30, SKIRT, 0.05, M=M)
    box('sill', S, 0, 3.02, 0.19, 5.9, 0.12, 0.38, SKIRT, 0.04, M=M)
    box('wm', S, 0, 3.3, 0.11, 0.15, 3.8, 0.16, SKIRT, 0.03, M=M)
    box('wm', S, 0, 5.12, 0.11, 5.1, 0.15, 0.15, SKIRT, 0.03, M=M)
    g = lambda pts, c, z: flat('sky', G, [(x, y, 0.02 + z) for x, y in pts], c, (0, 0, 1), M, bake=False)
    bands = ['#DDF4FF', '#CDEDFD', '#BAE5FB', '#A6DCF8', '#93D2F4']
    for i, c in enumerate(bands):
        g([(-2.6, 3.3 + i * 0.77), (2.6, 3.3 + i * 0.77), (2.6, 3.3 + (i + 1) * 0.77), (-2.6, 3.3 + (i + 1) * 0.77)], c, 0)
    g([(-2.6, 3.3), (2.6, 3.3), (2.6, 4.35), (1.9, 4.7), (0.9, 4.45), (0.1, 4.85), (-1.0, 4.4), (-1.9, 4.6), (-2.6, 4.3)], '#A9DDB0', 0.008)
    g([(-2.6, 3.3), (2.6, 3.3), (2.6, 3.75), (1.5, 4.1), (0.2, 3.7), (-1.1, 4.05), (-2.6, 3.6)], '#7CC98A', 0.014)
    for cx, cy, s in ((-1.35, 6.15, 1.0), (1.3, 5.75, 0.8)):
        for dx, dy, r in ((-0.42, 0, 0.24), (0, 0.12, 0.36), (0.42, 0.02, 0.27)):
            g(ngon(cx + dx * s, cy + dy * s, r * s, 7, 0.2), '#FFFFFF', 0.010 + 0.001 * dx)
        g(rect(cx, cy - 0.13 * s, 1.05 * s, 0.24 * s), '#FFFFFF', 0.012)
    for cx in (3.1, -3.1):  # curtains: pleats, gathered against the wall
        n = 9
        V = []
        F = []
        xs = [cx - 0.55 + 1.1 * i / (n - 1) for i in range(n)]
        zs = [0.31 if i % 2 else 0.435 for i in range(n)]
        for y in (2.3, 7.5):
            for x, z in zip(xs, zs):
                V.append((x, y, z))
            for x in xs:
                V.append((x, y, 0.01))
        C = []
        for i in range(n - 1):
            F.append([i, i + 1, 2 * n + i + 1, 2 * n + i])
            C.append(CURT if i % 2 else CURTD)
            F.append([n + i, n + i + 1, i + 1, i])
            C.append(CURTD)
            F.append([2 * n + i, 2 * n + i + 1, 3 * n + i + 1, 3 * n + i])
            C.append(CURTD)
        for i in (0, n - 1):
            F.append([i, n + i, 3 * n + i, 2 * n + i])
            C.append(CURTD)
        P = Part('curtain', S, V, F, C, M)
        P.F = [
            (f if ((P.V[f[1]] - P.V[f[0]]).cross(P.V[f[2]] - P.V[f[0]])).dot(d_) > 0 else f[::-1])
            for f, d_ in zip(P.F, [Vector((0, 0, 1)), Vector((0, -1, 0)), Vector((0, 1, 0))] * (n - 1) + [Vector((-1, 0, 0)), Vector((1, 0, 0))])
        ]
    lathe('rod', S, -4.05, 7.62, 0.33, [(0.06, 0), (0.06, 8.1)], WOODD, 6, M=M @ T(0, 0, 0), axis='x')
    for x in (-4.1, 4.1):
        lathe('rodend', S, x - 0.13, 7.62, 0.33, [(0.05, 0), (0.15, 0.06), (0.15, 0.2), (0.05, 0.26)], YEL, 6, M=M, axis='x')


# ---------- pieces more than one room can use ----------
def book(x, y, z, w, h, d, c, yaw, mark=None, R=R):
    """a giant book lying flat; same numbers as addBook in the game"""
    M = T(x, y, z, yaw)
    for i, (a, cc) in enumerate(((0, CREAM), (0.025, CREAM2), (0.0, CREAM))):
        t = (h - 0.17) / 3
        box('pages', R, 0.02, 0.085 + i * t, 0, w - 0.06 - a, t + 0.002, d - 0.08 - a * 2, cc, 0, M=M)
    box('cov', R, 0, 0, 0, w + 0.13, 0.09, d + 0.09, c, 0.025, M=M)
    tp = box('cov', R, 0, h - 0.08, 0, w + 0.13, 0.09, d + 0.09, c, 0.025, M=M, dens=1.1)
    box('spine', R, -w / 2 - 0.05, 0.02, 0, 0.13, h - 0.04, d + 0.08, c, 0.03, M=M)
    if mark:
        for q, cc in mark:
            flat('mark', R, [(px, h + 0.01 + 0.006, pz) for px, pz in q], cc, (0, 1, 0), M, uv=tp, bake=False)


def blob(x, y, z, r, sy, c, seed, dens=1.0, R=R):
    """a faceted bush clump"""
    import bmesh

    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)
    q = random.Random(seed)
    V = [Vector((v.co.x * r, v.co.y * r * sy, v.co.z * r)) * (1 + q.uniform(-0.09, 0.09)) for v in bm.verts]
    F = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return Part('bush', R, V, orient(V, F, Vector((0, 0, 0))), c, T(x, y, z, yaw=seed * 0.7), dens=dens)


def plant(x, z):
    lathe('pot', R, x, 0, z, [(0.50, 0), (0.66, 0.70), (0.75, 0.70), (0.75, 0.95), (0.62, 0.95), (0.60, 0.86)], POT, 8, caps=(False, False))
    lathe('soil', R, x, 0.82, z, [(0.62, 0.0), (0.40, 0.07)], '#5B3A29', 8, caps=(False, True))
    lathe('stem', R, x, 0.86, z, [(0.11, 0), (0.08, 0.6)], WOODD, 6, caps=(False, False))
    for dx, y, dz, r, sy, c, k in (
        (-0.16, 1.46, 0.14, 0.56, 0.80, GREEND, 1),
        (0.24, 1.52, -0.12, 0.52, 0.85, GREEN, 2),
        (0.10, 1.62, 0.30, 0.46, 0.85, GREEN, 3),
        (-0.26, 1.72, -0.22, 0.48, 0.85, GREEN, 4),
        (0.02, 2.08, 0.02, 0.54, 0.92, '#67C077', 5),
    ):
        blob(x + dx, y, z + dz, r, sy, c, k)


def lamp(x=0, z=0, col=YEL):
    """hangs from the ceiling, its lowest point is 7.97 above the floor"""
    lathe('shade', R, x, 7.97, z, [(0.90, 0), (0.86, 0.10), (0.50, 0.52), (0.22, 0.64)], col, 10, caps=(False, True))
    lathe('shadein', R, x, 7.97, z, [(0.90, 0), (0.84, 0.10), (0.47, 0.50), (0, 0.56)], CREAM, 10, inside=True, caps=(False, False))
    lathe('cord', R, x, 8.6, z, [(0.09, 0), (0.09, 0.12), (0.035, 0.18), (0.035, 1.38)], NAVY, 6, caps=(False, False))
    lathe('rose', R, x, 9.88, z, [(0.16, 0), (0.34, 0.12)], SKIRT, 10, caps=(True, False))
    lathe('bulb', G, x, 8.02, z, [(0, 0), (0.17, 0.06), (0.24, 0.20), (0.14, 0.36)], '#FFF4C9', 8, bake=False)


# ---------- the first version of a new map ----------
def blockout(key, done=()):
    """a plain box on every collider that isn't modelled yet; put a collider's number (its place in <key>.json, from 0) in done once it is"""
    import json, pathlib

    cols = [SOFA, YEL, BLU, ORG, PURP, GREEN, OAK, RED]
    for i, b in enumerate(json.loads((pathlib.Path(__file__).resolve().parent.parent / 'maps' / f'{key}.json').read_text())):
        m, M = b['min'], b['max']
        y = max(0, m[1])
        if i not in done and not b.get('toy'):  # a thing that wakes up draws itself
            box(
                f'block {i}',
                E if b['extra'] else R,
                (m[0] + M[0]) / 2,
                y,
                (m[2] + M[2]) / 2,
                M[0] - m[0],
                M[1] - y,
                M[2] - m[2],
                cols[i % len(cols)],
                0.05,
            )
