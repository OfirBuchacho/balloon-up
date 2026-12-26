"""Does the model of a map sit on the colliders the game uses, and is it light enough?     check_map.py gym [--all]
A surface a player stands on, or bumps into, has to be drawn where the collider is. Some things can't match, such as a
round ball on a square collider: look at them in the game, then list them in CHECKED in the map's file, with the reason.
--all prints every small difference too."""

import sys, json, struct, numpy as np
from pathlib import Path
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
key = sys.argv[1]
ALL = '--all' in sys.argv
sys.path[:0] = [str(ROOT / 'art/tools'), str(ROOT / 'art/maps')]
CHECKED = getattr(__import__(key), 'CHECKED', {})
glb, jpg = ROOT / f'public/models/{key}.glb', ROOT / f'public/models/{key}_light.jpg'
LIMITS = dict(triangles=30000, glb_kb=700, light_kb=300)
PROBLEMS = []


def load(path):
    d = path.read_bytes()
    n = struct.unpack('<I', d[12:16])[0]
    return json.loads(d[20 : 20 + n]), d[28 + n :]


J, BIN = load(glb)


def tree(names):
    V = []
    F = []
    for nd in J['nodes']:
        if nd['name'] not in names:
            continue
        p = J['meshes'][nd['mesh']]['primitives'][0]
        a = J['accessors'][p['attributes']['POSITION']]
        v = J['bufferViews'][a['bufferView']]
        X = np.frombuffer(BIN, np.float32, a['count'] * 3, v['byteOffset']).reshape(-1, 3)
        a = J['accessors'][p['indices']]
        v = J['bufferViews'][a['bufferView']]
        I = np.frombuffer(BIN, np.uint16 if a['componentType'] == 5123 else np.uint32, a['count'], v['byteOffset']).reshape(-1, 3)
        k = len(V)
        V += [Vector(map(float, x)) for x in X]
        F += [[int(i) + k for i in t] for t in I]
    return BVHTree.FromPolygons(V, F)


T = tree(('Shell', 'Room', 'RoomExtra'))
COLLIDERS = json.loads((ROOT / f'art/maps/{key}.json').read_text())
B = [(b['min'], b['max'], b['extra']) for b in COLLIDERS]
TOY = {i for i, b in enumerate(COLLIDERS) if b.get('toy')}  # drawn by a thing that wakes up, not by the map's model
name = lambda i: 'collider %d%s x %.2f..%.2f  y %.2f..%.2f  z %.2f..%.2f' % (
    i,
    ' (extra)' if B[i][2] else '',
    B[i][0][0],
    B[i][1][0],
    B[i][0][1],
    B[i][1][1],
    B[i][0][2],
    B[i][1][2],
)
inside = lambda p, skip=-1: any(i != skip and all(m[k] < p[k] < M[k] for k in range(3)) for i, (m, M, _) in enumerate(B))
down, up = Vector((0, -1, 0)), Vector((0, 1, 0))
# ---- how light it is
tris = sum(J['accessors'][m['primitives'][0]['indices']]['count'] // 3 for m in J['meshes'])
for what, have, most in (
    ('triangles', tris, LIMITS['triangles']),
    ('model, KB', glb.stat().st_size / 1024, LIMITS['glb_kb']),
    ('light, KB', jpg.stat().st_size / 1024, LIMITS['light_kb']),
):
    print('%-10s %6d of at most %d' % (what, have, most))
    have <= most or PROBLEMS.append(f'{what}: {have:.0f} is more than {most}')
if 'light' not in J['scenes'][0].get('extras', {}):
    PROBLEMS.append('the light settings are missing from the .glb, build it with build_map.py')
# ---- surfaces you stand on
n = 0
for i, (m, M, _) in enumerate(B):
    if M[1] > 7.5 or i in TOY:
        continue
    w, d = M[0] - m[0], M[2] - m[2]
    ex = min(0.2, w * 0.25)
    ez = min(0.2, d * 0.25)
    D = []
    for u in np.linspace(m[0] + ex, M[0] - ex, 9):
        for v in np.linspace(m[2] + ez, M[2] - ez, 9):
            if (
                abs(u) > 12.85
                or abs(v) > 9.8
                or inside((u, M[1] + 0.02, v), i)
                or any(
                    j != i and q[0][0] < u < q[1][0] and q[0][2] < v < q[1][2] and abs(q[1][1] - M[1]) < 0.2 and q[1][1] > M[1]
                    for j, q in enumerate(B)
                )
            ):
                continue
            h = T.ray_cast(Vector((u, M[1] + 0.6 if not inside((u, M[1] + 0.6, v), i) else M[1] + 0.1, v)), down, 3)
            D.append((h[0].y - M[1]) if h[0] else -9)
    if not D:
        continue
    n += 1
    a, lo, hi = float(np.median(D)), float(min(D)), float(max(D))
    if abs(a) > 0.04 or lo < -0.06 or hi > 0.06:
        ALL and print('  top  ', name(i), '| drawn %.2f from it (from %.2f to %.2f)' % (a, lo, hi))
        abs(a) > 0.12 and i not in CHECKED and PROBLEMS.append(
            'top of ' + name(i) + (f': drawn {a:.2f} m away' if a > -9 else ': nothing is drawn there')
        )
print('tops checked:', n)
# ---- sides you bump into
n = 0
for i, (m, M, _) in enumerate(B):
    if i in TOY:
        continue
    S = []
    for ax_, sg in ((0, -1), (0, 1), (2, -1), (2, 1)):
        o = 2 - ax_
        for a in np.linspace(0.15, 0.85, 5):
            for h in np.linspace(0.2, 0.8, 4):
                p = [0, 0, 0]
                p[ax_] = (m if sg < 0 else M)[ax_] + sg * 0.4
                p[o] = m[o] + (M[o] - m[o]) * a
                p[1] = m[1] + (M[1] - m[1]) * h
                lim = 13 if ax_ == 0 else 10
                if (
                    abs(p[ax_]) > lim - 0.05
                    or abs(p[o]) > (10 if ax_ == 0 else 13) - 0.1
                    or any(inside([p[k] - (sg * t if k == ax_ else 0) for k in range(3)], i) for t in (0, 0.1, 0.2, 0.3, 0.39, 0.45))
                ):
                    continue
                q = [0, 0, 0]
                q[ax_] = -sg
                r = T.ray_cast(Vector(p), Vector(q), 1.2)
                S.append((r[3] - 0.4) if r[0] else 9)
    if not S:
        continue
    n += len(S)
    off = sum(abs(s) > 0.12 for s in S)
    if off and ALL:
        print(
            '  side ',
            name(i),
            '| %d of %d samples off, up to %.2f' % (off, len(S), max((abs(s) for s in S if s < 9), default=9)),
            '(some hit nothing)' if 9 in S else '',
        )
    if off > len(S) * 0.5 and i not in CHECKED:
        PROBLEMS.append('sides of ' + name(i) + ': most of them are drawn somewhere else')
print('side samples:', n)
# ---- where you walk nothing may stand in the way: neither on open floor nor under tables
F = []
n = 0
for u in np.arange(-12.4, 12.41, 0.1):  # a player's middle never comes closer to the wall
    for v in np.arange(-9.4, 9.41, 0.1):
        over = [m[1] for m, M, _ in B if m[0] - 0.13 < u < M[0] + 0.13 and m[2] - 0.13 < v < M[2] + 0.13]
        free = min(over + [7.5])
        if free < 1.5:
            continue  # something solid stands here, or it's too low to walk under
        n += 1
        h = T.ray_cast(Vector((u, 0.03, v)), up, free - 0.07)
        if h[0]:
            F.append((round(float(u), 1), round(h[0].y, 2), round(float(v), 1)))
print('walking space:', n, 'samples,', len(F), 'with something in the way', F[:8])
if len(F) > n * 0.002:
    PROBLEMS.append(f'things stand where players walk through: {F[:5]}')
if CHECKED:
    print('looked at and accepted:', ', '.join(f'{i} ({why})' for i, why in CHECKED.items()))
print('\n' + ('NEEDS A LOOK:\n  ' + '\n  '.join(PROBLEMS) if PROBLEMS else 'all good'))
sys.exit(1 if PROBLEMS else 0)
