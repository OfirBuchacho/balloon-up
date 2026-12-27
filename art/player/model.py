"""Balloon Up! player: low-poly mesh, weights and skeleton (faces -Y, Z up, its right hand is on -X).
The shirt is one welded piece (body + sleeves) modelled with the arms half raised, so shoulders bend like cloth."""

import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree

# ---------- skeleton ----------
PHI = math.radians(48)
UP = 0.205
FO = 0.180
KN = 0.085  # rest angle of the arms, arm lengths
J = {'root': (0, 0, 0), 'hips': (0, 0, 0.56), 'spine': (0, 0, 0.68), 'chest': (0, 0, 0.84), 'head': (0, 0, 1.10), 'hair': (0, 0.01, 1.36)}
PAR = {'root': None, 'hips': 'root', 'spine': 'hips', 'chest': 'spine', 'head': 'chest', 'hair': 'head'}
TAIL = {'root': (0, 0.18, 0), 'hips': (0, 0, 0.68), 'spine': (0, 0, 0.84), 'chest': (0, 0, 1.06), 'head': (0, 0, 1.34), 'hair': (0, 0.01, 1.62)}
J = {k: Vector(v) for k, v in J.items()}
TAIL = {k: Vector(v) for k, v in TAIL.items()}
D0 = {}
RREF = {}
SH = {}
for s, n in ((-1, 'R'), (1, 'L')):
    d = Vector((s * math.sin(PHI), 0, -math.cos(PHI)))
    D0[n] = d
    RREF[n] = Matrix.Rotation(-s * PHI, 3, 'Y')
    A = Vector((s * 0.212, 0, 0.990))
    SH[n] = A
    J['shoulder_' + n] = Vector((s * 0.06, 0, 1.0))
    TAIL['shoulder_' + n] = A.copy()
    PAR['shoulder_' + n] = 'chest'
    J['arm_' + n] = A.copy()
    J['fore_' + n] = A + d * UP
    J['hand_' + n] = A + d * (UP + FO)
    J['fing_' + n] = A + d * (UP + FO + KN)
    TAIL['arm_' + n] = J['fore_' + n].copy()
    TAIL['fore_' + n] = J['hand_' + n].copy()
    TAIL['hand_' + n] = J['fing_' + n].copy()
    TAIL['fing_' + n] = A + d * (UP + FO + KN + 0.09)
    PAR['arm_' + n] = 'shoulder_' + n
    PAR['fore_' + n] = 'arm_' + n
    PAR['hand_' + n] = 'fore_' + n
    PAR['fing_' + n] = 'hand_' + n
    J['leg_' + n] = Vector((s * 0.11, 0, 0.54))
    J['shin_' + n] = Vector((s * 0.11, 0, 0.30))
    J['foot_' + n] = Vector((s * 0.11, 0, 0.09))
    J['toe_' + n] = Vector((s * 0.11, -0.112, 0.022))
    TAIL['leg_' + n] = J['shin_' + n].copy()
    TAIL['shin_' + n] = J['foot_' + n].copy()
    TAIL['foot_' + n] = J['toe_' + n].copy()
    TAIL['toe_' + n] = Vector((s * 0.11, -0.205, 0.022))
    PAR['leg_' + n] = 'hips'
    PAR['shin_' + n] = 'leg_' + n
    PAR['foot_' + n] = 'shin_' + n
    PAR['toe_' + n] = 'foot_' + n
ORDER = (
    ['root', 'hips', 'spine', 'chest', 'head', 'hair']
    + [b + '_' + n for n in 'RL' for b in ('shoulder', 'arm', 'fore', 'hand', 'fing')]
    + [b + '_' + n for n in 'RL' for b in ('leg', 'shin', 'foot', 'toe')]
)

SKIN = '#F4B98A'
NAVY = '#33436B'
CUFF = '#465A8C'
CREAM = '#FFF1D6'
WHITE = '#FFFFFF'
RED = '#EF5B4C'
SHIRT = '#FF8A34'
TRIM = 1.0  # TRIM: sole, laces and heel tab follow the shirt colour


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)


# ---------- geometry helpers ----------
class Geo:
    """plain lists: vertices, weights, faces, face colour, face material (0 shirt, 1 body, 2 hair), occlusion group"""

    def __init__(s):
        s.tone = None
        s.v = []
        s.w = []
        s.f = []
        s.fc = []
        s.fm = []
        s.grp = []

    def add(s, bm, col, W, mat=1, grp='body', recalc=True):
        if recalc:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.verts.ensure_lookup_table()
        bm.verts.index_update()
        b = len(s.v)
        for v in bm.verts:
            s.v.append(v.co.copy())
            s.w.append(W[v] if isinstance(W, dict) and v in W else W)
            s.grp.append(grp)
        for f in bm.faces:
            s.f.append([b + v.index for v in f.verts])
            c_ = col[f] if isinstance(col, dict) else col
            s.fc.append(c_)
            s.fm.append(0 if isinstance(c_, float) and mat == 1 else mat)  # a plain grey takes the shirt colour
        bm.free()


def tube(G, rings, col, seg=8, c=(0, 0), sx=1, sy=1, phase=0, mat=1, grp='body', M=None, caps=(True, True)):
    """rings: (radius, z, {bone:weight})"""
    bm = bmesh.new()
    W = {}
    R = []
    for rad, z, w in rings:
        L = []
        for i in range(seg if rad > 1e-4 else 1):
            a = phase + 2 * math.pi * i / seg
            p = Vector((c[0] + rad * sx * math.cos(a), c[1] + rad * sy * math.sin(a), z))
            v = bm.verts.new(M @ p if M else p)
            W[v] = w
            L.append(v)
        R.append(L)
    for a, b in zip(R, R[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            elif len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    if caps[0] and len(R[0]) > 1:
        bm.faces.new(R[0][::-1])
    if caps[1] and len(R[-1]) > 1:
        bm.faces.new(R[-1])
    G.add(bm, col, W, mat, grp)


def ico(G, r, col, loc, scale, W, grp='body', mat=1):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    for v in bm.verts:
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2])) + Vector(loc)
    G.add(bm, col, W, mat, grp)


# ---------- shirt: one welded piece ----------
def shirt(G):
    bm = bmesh.new()
    W = {}

    def V(p, w):
        v = bm.verts.new(p)
        W[v] = w
        return v

    # left half of every ring: front centre, front, side-front, side-back, back, back centre
    R = [
        [(0, -0.152, 0.606), (0.118, -0.138, 0.608), (0.203, -0.060, 0.616), (0.203, 0.060, 0.618), (0.118, 0.138, 0.612), (0, 0.150, 0.610)],
        [(0, -0.170, 0.722), (0.128, -0.153, 0.722), (0.222, -0.066, 0.725), (0.222, 0.066, 0.728), (0.128, 0.148, 0.730), (0, 0.160, 0.730)],
        [(0, -0.166, 0.868), (0.128, -0.150, 0.868), (0.210, -0.066, 0.872), (0.210, 0.066, 0.872), (0.126, 0.148, 0.872), (0, 0.160, 0.872)],
        [(0, -0.152, 0.965), (0.114, -0.141, 0.965), (0.182, -0.094, 0.962), (0.182, 0.094, 0.962), (0.114, 0.144, 0.968), (0, 0.155, 0.970)],
        [(0, -0.110, 1.038), (0.080, -0.103, 1.042), (0.158, -0.052, 1.050), (0.158, 0.052, 1.050), (0.080, 0.106, 1.052), (0, 0.116, 1.050)],
        [(0, -0.076, 1.090), (0.054, -0.064, 1.093), (0.088, -0.025, 1.102), (0.088, 0.025, 1.102), (0.054, 0.064, 1.106), (0, 0.076, 1.106)],
    ]

    def wt(r, i, n):
        A, S = 'arm_' + n, 'shoulder_' + n
        side = i in (2, 3)
        if r == 0:
            return {'hips': 0.7, 'spine': 0.3}
        if r == 1:
            return {'spine': 0.85, 'hips': 0.15}
        if r == 2:
            return {'chest': 0.75, 'spine': 0.17, A: 0.08} if side else {'chest': 0.72, 'spine': 0.28}
        if r == 3:
            return {'chest': 0.52, S: 0.26, A: 0.22} if side else {'chest': 1}
        if r == 4:
            return {'chest': 0.22, S: 0.56, A: 0.22} if side else ({'chest': 0.8, S: 0.2} if i in (1, 4) else {'chest': 1})
        return {'chest': 1}

    rings = []
    for r, h in enumerate(R):
        L = [V(p, wt(r, i, 'L')) for i, p in enumerate(h)]
        Rr = [V((-h[i][0], h[i][1], h[i][2]), wt(r, i, 'R')) for i in (4, 3, 2, 1)]
        rings.append(L + Rr)  # F0 F1 SF SB B1 B0 | B1' SB' SF' F1'
    for r in range(5):
        for i in range(10):
            if r in (2, 3) and i in (2, 7):
                continue  # the armholes
            j = (i + 1) % 10
            bm.faces.new((rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i]))
    TINT = {}
    TINT[bm.faces.new(rings[0][::-1])] = 0.45
    bm.faces.new(rings[5])  # .45: inside of the shirt, in shade
    for s, n in ((-1, 'R'), (1, 'L')):
        ix = {'L': (2, 3), 'R': (8, 7)}[n]  # side-front, side-back
        hole = [rings[4][ix[0]], rings[4][ix[1]], rings[3][ix[1]], rings[2][ix[1]], rings[2][ix[0]], rings[3][ix[0]]]
        d = D0[n]
        u = Vector((s * math.cos(PHI), 0, math.sin(PHI)))
        y = Vector((0, 1, 0))
        th = [-30, 30, 90, 150, -150, -90]
        prev = hole
        for dist, rad, w in (
            (0.050, 0.088, {'arm_' + n: 0.74, 'shoulder_' + n: 0.26}),
            (0.112, 0.094, {'arm_' + n: 1}),
            (0.170, 0.096, {'arm_' + n: 1}),
        ):
            C = SH[n] + d * dist
            ring = [V(C + u * (rad * math.cos(math.radians(a))) + y * (rad * 0.96 * math.sin(math.radians(a))), w) for a in th]
            for i in range(6):
                j = (i + 1) % 6
                bm.faces.new((prev[i], prev[j], ring[j], ring[i]))
            prev = ring
        TINT[bm.faces.new(prev)] = 0.45
    for f in bm.faces:
        TINT.setdefault(f, 1.0)
    b = len(G.v)
    G.add(bm, TINT, W, 0, 'body')
    for i in range(b, len(G.v)):
        if sum(x for k, x in G.w[i].items() if k.startswith('arm_')) > 0.5:
            G.grp[i] = 'arm'


# ---------- sneakers: lofted along the foot, so the sole follows the shoe ----------
SHOE = [  # y, outer/inner half width, sole height off the floor, top height, outer/inner half width at the top
    (0.104, 0.034, 0.034, 0.010, 0.112, 0.024, 0.024),
    (0.076, 0.064, 0.062, 0.001, 0.136, 0.042, 0.042),
    (0.010, 0.071, 0.066, 0.000, 0.146, 0.052, 0.050),
    (-0.052, 0.073, 0.063, 0.000, 0.128, 0.044, 0.042),
    (-0.112, 0.086, 0.076, 0.000, 0.094, 0.050, 0.050),
    (-0.166, 0.074, 0.074, 0.003, 0.077, 0.042, 0.046),
    (-0.202, 0.044, 0.050, 0.011, 0.058, 0.024, 0.030),
]


def shoe(G, s, n):
    bm = bmesh.new()
    W = {}
    C = {}
    cx = s * 0.11
    F, T = 'foot_' + n, 'toe_' + n
    S = 0.027
    R = []
    for k, (y, wo, wi, zb, h, to, ti) in enumerate(SHOE):
        w = {F: 1} if k < 4 else ({F: 0.5, T: 0.5} if k == 4 else {T: 1})
        m = zb + S + 0.004
        mid = m + (h - m) * 0.52
        P = [
            (wo * 0.92, zb),
            (wo + 0.007, zb + S * 0.45),
            (wo + 0.006, zb + S),
            (wo - 0.004, m),
            (wo - 0.004, mid),
            (to, h),
            (-ti, h),
            (-(wi - 0.004), mid),
            (-(wi - 0.004), m),
            (-(wi + 0.006), zb + S),
            (-(wi + 0.007), zb + S * 0.45),
            (-wi * 0.92, zb),
        ]
        L = []
        for x, z in P:
            v = bm.verts.new((cx + s * x, y, z))
            W[v] = w
            L.append(v)
        R.append(L)
    N = 12
    sole = {0, 1, 2, 8, 9, 10, 11}
    for k in range(len(R) - 1):
        for i in range(N):
            j = (i + 1) % N
            f = bm.faces.new((R[k][i], R[k][j], R[k + 1][j], R[k + 1][i]))
            C[f] = TRIM if i in sole else CREAM
            if i in (3, 4, 5, 6, 7) and k == 0:
                C[f] = TRIM  # heel tab
            if i in (3, 4, 5, 6, 7) and k >= 4:
                C[f] = WHITE  # toe cap
    for L, c in ((R[0], TRIM), (R[-1], WHITE)):
        f = bm.faces.new((L[0], L[1], L[2], L[9], L[10], L[11]))
        C[f] = TRIM
        f = bm.faces.new((L[2], L[3], L[4], L[5], L[6], L[7], L[8], L[9]))
        C[f] = c
    # laces: two bars across the tongue
    for y, h in ((-0.090, 0.1065), (-0.110, 0.0957)):
        q = []
        for dy, dz in ((0.007, 0.0036), (-0.007, -0.0048)):
            for x in (-0.046, 0.046):
                for up in (-0.006, 0.008):
                    v = bm.verts.new((cx + x, y + dy, h + dz + up))
                    W[v] = {F: 1}
                    q.append(v)
        a, b, c, d, e, f_, g, h_ = q
        for t in ((b, d, h_, f_), (a, b, f_, e), (c, g, h_, d), (a, c, d, b), (e, f_, h_, g)):
            C[bm.faces.new(t)] = TRIM
    G.add(bm, C, W)


# ---------- open hands with a thumb and a curling finger block ----------
def arm_rings(n):
    """radius, distance from the shoulder, weights; the fourth is where a top ends and the bare forearm begins"""
    A, E = 'arm_' + n, 'fore_' + n
    return [(0.055, 0.120, {A: 1}), (0.060, 0.182, {A: 0.8, E: 0.2}), (0.060, 0.228, {A: 0.2, E: 0.8}), (0.057, 0.275, {E: 1}), (0.049, UP + FO + 0.030, {E: 1})]


def arm_tube(G, n, rings, caps=(True, True)):
    j = SH[n]
    M = Matrix.Translation(j) @ RREF[n].to_4x4() @ Matrix.Translation(-j)
    tube(G, [(r, j.z - d, w) for r, d, w in rings], SKIN, 6, (j.x, 0), grp='arm', M=M, caps=caps)


def arm(G, s, n, upper=True):
    H, K = 'hand_' + n, 'fing_' + n
    j = SH[n]
    M = Matrix.Translation(j) @ RREF[n].to_4x4() @ Matrix.Translation(-j)
    x = j.x
    z = j.z
    R = arm_rings(n)
    arm_tube(G, n, R if upper else R[3:], (upper, True))
    bm = bmesh.new()
    W = {}
    R = []
    w0 = z - UP - FO
    for dz, a, b, yo, w in (
        (0.014, 0.046, 0.040, 0, {H: 1}),
        (-0.036, 0.070, 0.041, 0, {H: 1}),
        (-KN, 0.073, 0.035, 0, {H: 0.5, K: 0.5}),
        (-0.140, 0.066, 0.029, 0.002, {K: 1}),
        (-0.178, 0.042, 0.019, 0.004, {K: 1}),
    ):
        L = []
        for px, py in ((-a, 0), (-a * 0.55, -b), (a * 0.55, -b), (a, 0), (a * 0.55, b), (-a * 0.55, b)):
            v = bm.verts.new(M @ Vector((x + px, py + yo, w0 + dz)))
            W[v] = w
            L.append(v)
        R.append(L)
    for a, b in zip(R, R[1:]):
        for i in range(6):
            k = (i + 1) % 6
            bm.faces.new((a[i], a[k], b[k], b[i]))
    bm.faces.new(R[0][::-1])
    bm.faces.new(R[-1])
    G.add(bm, SKIN, W, 1, 'arm')
    bm = bmesh.new()
    R = []
    for (px, py, pz), r in (((-0.046, -0.004, -0.012), 0.026), ((-0.088, -0.014, -0.052), 0.025), ((-0.104, -0.018, -0.096), 0.015)):
        R.append(
            [
                bm.verts.new(M @ Vector((x + s * px + s * r * q * 0.9, py + r * t, w0 + pz + r * q * 0.45)))
                for q, t in ((1, 0), (0, 1), (-1, 0), (0, -1))
            ]
        )
    for a, b in zip(R, R[1:]):
        for i in range(4):
            k = (i + 1) % 4
            bm.faces.new((a[i], a[k], b[k], b[i]))
    bm.faces.new(R[0][::-1])
    bm.faces.new(R[-1])
    G.add(bm, SKIN, {H: 1}, 1, 'arm')


HEAD = [(0.13, 0.03), (0.225, 0.10), (0.25, 0.24), (0.225, 0.38), (0.13, 0.46)]  # radius, height above the neck joint


def body():
    G = Geo()
    P8 = math.pi / 8
    for s, n in ((-1, 'R'), (1, 'L')):
        L, S = 'leg_' + n, 'shin_' + n
        tube(
            G,
            [
                (0.098, 0.575, {L: 0.6, 'hips': 0.4}),
                (0.1, 0.50, {L: 1}),
                (0.095, 0.375, {L: 1}),
                (0.094, 0.322, {L: 0.75, S: 0.25}),
                (0.092, 0.278, {L: 0.25, S: 0.75}),
                (0.088, 0.22, {S: 1}),
                (0.083, 0.098, {S: 1}),
            ],
            NAVY,
            6,
            (s * 0.11, 0),
            phase=math.pi / 6,
        )
        tube(
            G,
            [(0.086, 0.152, {S: 1}), (0.0995, 0.139, {S: 1}), (0.1005, 0.090, {S: 1}), (0.080, 0.086, {S: 1})],
            CUFF,
            6,
            (s * 0.11, 0.0195),
            sx=0.90,
        )  # rolled-up hem: closes the top of the shoe
        shoe(G, s, n)
    tube(G, [(0.165, 0.475, {'hips': 1}), (0.212, 0.55, {'hips': 1}), (0.186, 0.645, {'hips': 1})], NAVY, 8, sy=0.78, phase=P8)
    shirt(G)
    tube(G, [(0.075, 1.04, {'chest': 1}), (0.075, 1.165, {'head': 1})], SKIN, 6)
    tube(G, [(r, 1.10 + z, {'head': 1}) for r, z in HEAD], SKIN, 8, sy=0.94, phase=P8)
    for s in (-1, 1):
        ico(G, 0.05, SKIN, (s * 0.245, 0.01, 1.33), (0.5, 0.8, 1), {'head': 1})
    for s, n in ((-1, 'R'), (1, 'L')):
        arm(G, s, n)
    return G


# ---------- soft contact shading baked into the vertex colours ----------
def occlusion(G, k=0.55, dist=0.24, n=96, extra=None):
    trees = {}
    for g in set(G.grp):
        F = [f for f in G.f if G.grp[f[0]] == g]
        Vv = list(G.v)
        if extra:
            b = len(Vv)
            Vv += extra.v
            F += [[b + i for i in f] for f in extra.f]
        trees[g] = BVHTree.FromPolygons(Vv, F)
    N = [Vector() for _ in G.v]
    for f in G.f:
        a, b, c = G.v[f[0]], G.v[f[1]], G.v[f[2]]
        q = (b - a).cross(c - a)
        if q.length > 1e-12:
            for i in f:
                N[i] += q.normalized()
    dirs = []
    for i in range(n):
        z = 1 - (i + 0.5) / n
        r = math.sqrt(max(0, 1 - z * z))
        a = i * 2.399963
        dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    out = []
    for p, nm, g in zip(G.v, N, G.grp):
        nm = nm.normalized() if nm.length > 1e-6 else Vector((0, 0, 1))
        q = Vector((0, 0, 1)).rotation_difference(nm)
        hit = tot = 0
        for d in dirs:
            tot += d.z
            h = trees[g].ray_cast(p + nm * 0.004, q @ d, dist)
            if h[0] is not None:
                hit += d.z * (1 - h[3] / dist * 0.6)
        out.append(1 - k * hit / tot)
    return out


def material(name, tint, two_sided=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = not two_sided
    nt = m.node_tree
    b = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Roughness'].default_value = 0.85
    m.diffuse_color = (*tint, 1)
    at = nt.nodes.new('ShaderNodeVertexColor')
    at.layer_name = 'Col'
    mx = nt.nodes.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    mx.blend_type = 'MULTIPLY'
    mx.inputs[0].default_value = 1
    mx.inputs[6].default_value = (*tint, 1)
    nt.links.new(at.outputs[0], mx.inputs[7])
    nt.links.new(mx.outputs[2], b.inputs['Base Color'])
    return m


def mesh(name, G, ao, mats, ro):
    """mats: {geo material index: blender material}"""
    me = bpy.data.meshes.new(name)
    me.from_pydata(G.v, [], G.f)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    keys = [k for k in mats if k in G.fm]
    [me.materials.append(mats[k]) for k in keys]
    ca = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    me.color_attributes.active_color = ca
    for p, c, m in zip(me.polygons, G.fc, G.fm):
        p.use_smooth = False
        p.material_index = keys.index(m)
        base = (c,) * 3 if isinstance(c, float) else lin(c)
        for li in p.loop_indices:
            a = ao[me.loops[li].vertex_index] * (G.tone[me.loops[li].vertex_index] if G.tone else 1)
            ca.data[li].color = (base[0] * a, base[1] * a, base[2] * a, 1)
    vg = {b: ob.vertex_groups.new(name=b) for b in ORDER}
    for i, w in enumerate(G.w):
        for b, x in w.items():
            vg[b].add([i], x, 'REPLACE')
    ob.parent = ro
    md = ob.modifiers.new('Rig', 'ARMATURE')
    md.object = ro
    return ob


def armature():
    ad = bpy.data.armatures.new('PlayerRig')
    ro = bpy.data.objects.new('PlayerRig', ad)
    bpy.context.scene.collection.objects.link(ro)
    bpy.context.view_layer.objects.active = ro
    ro.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for b in ORDER:
        e = ad.edit_bones.new(b)
        e.head = J[b]
        e.tail = TAIL[b]
        e.roll = 0
        if PAR[b]:
            e.parent = ad.edit_bones[PAR[b]]
    bpy.ops.object.mode_set(mode='OBJECT')
    ad.display_type = 'STICK'
    ro.show_in_front = True
    return ro
