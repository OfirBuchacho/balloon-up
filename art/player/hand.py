"""First-person arms for Balloon Up!  Axes: x right, y forward (away from the eye), z up.
Every bone rests with identity axes, so the game can pose it with plain rotations."""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))
import bpy, bmesh, math, json, struct, os
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import model as B
from model import Geo, lin

bpy.ops.wm.read_factory_settings(use_empty=True)
SKIN = '#F4B98A'
WARM = '#EFA97B'
PALE = '#F8C79C'  # skin, fingertips and knuckles, inside of the hand
L1, L2 = 0.23, 0.205  # upper arm, forearm
BONES = ['root']
HEAD = {'root': Vector()}
PAR = {'root': None}


def bone(n, p, h):
    BONES.append(n)
    PAR[n] = p
    HEAD[n] = Vector(h)


FX = [-0.0505, -0.0170, 0.0165, 0.0485]
FY = [0.106, 0.112, 0.107, 0.096]
FZ = [0.000, 0.003, 0.002, -0.003]  # knuckles: index to little finger
FL = [0.083, 0.092, 0.085, 0.066]
FR = [0.0178, 0.0184, 0.0178, 0.0160]
FA = [7, 2, -3, -9]  # length, radius, spread (degrees, + turns towards the thumb)
TB = Vector((-0.046, 0.026, -0.012))
TD = Vector((-0.66, 0.70, -0.22)).normalized()
TL = (0.050, 0.046)
G = Geo()


def add_faces(rings, cols, W, mat, grp, cap=(True, True), capcol=None):
    """rings: list of vertex loops (lists of Vector); W: weights per ring"""
    bm = bmesh.new()
    R = []
    w = {}
    C = {}
    for L, ww in zip(rings, W):
        r = []
        for p in L:
            v = bm.verts.new(p)
            w[v] = ww
            r.append(v)
        R.append(r)
    n = len(R[0])
    for k, (a, b) in enumerate(zip(R, R[1:])):
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((a[i], a[j], b[j], b[i]))
            c = cols[k]
            C[f] = c[i] if isinstance(c, (list, tuple)) and not isinstance(c, str) else c
    if cap[0]:
        C[bm.faces.new(R[0][::-1])] = capcol or C[next(iter(C))]
    if cap[1]:
        C[bm.faces.new(R[-1])] = capcol or (cols[-1][0] if isinstance(cols[-1], (list, tuple)) else cols[-1])
    G.add(bm, C, w, mat, grp)


def oval(c, M, rx, rz, n, phase=0, squ=0):
    out = []
    for i in range(n):
        a = phase + 2 * math.pi * i / n
        x, z = math.cos(a), math.sin(a)
        out.append(c + M @ Vector((rx * x, 0, rz * z)))
    return out


def side(n):
    sx = 1 if n == 'R' else -1
    m = lambda v: Vector((v[0] * sx, v[1], v[2]))
    I = Matrix.Identity(3)
    A, E, H = 'arm_' + n, 'fore_' + n, 'hand_' + n
    bone(A, 'root', (0, -L1 - L2, 0))
    bone(E, A, (0, -L2, 0))
    bone(H, E, (0, 0, 0))
    g = 'arm' + n
    # ---- sleeve: a loose T-shirt sleeve with a folded hem ----
    ph = math.pi / 8
    y0 = -L1 - L2
    hem = -L2 - 0.052
    prof = [
        (y0 - 0.42, 0.150, 1.0),
        (y0 - 0.14, 0.128, 1.0),
        (y0 + 0.02, 0.106, 1.0),
        (hem - 0.030, 0.088, 1.0),
        (hem - 0.026, 0.0905, 0.90),
        (hem, 0.0925, 0.90),
        (hem + 0.001, 0.080, 0.72),
        (hem - 0.034, 0.066, 0.5),
    ]  # runs on past the shoulder, so its end is never on screen
    add_faces([oval(Vector((0, y, 0)), I, r, r * 0.94, 8, ph) for y, r, _ in prof], [p[2] for p in prof[1:]], [{A: 1}] * len(prof), 0, 'sl' + n)
    # ---- upper arm: rounded end, the forearm turns freely around it. Bare all the way up, for whoever wears a tank top ----
    ua = [(y0 - 0.42, 0.118), (y0 - 0.14, 0.104), (y0 + 0.02, 0.086), (-L2 - 0.115, 0.072)]
    ua += [(-L2 - 0.055, 0.0585), (-L2 - 0.012, 0.053), (-L2 + 0.022, 0.041), (-L2 + 0.040, 0.018)]
    add_faces([oval(Vector((0, y, 0)), I, r, r * 0.96, 8, ph) for y, r in ua], [SKIN] * (len(ua) - 1), [{A: 1}] * len(ua), 1, g)
    # ---- forearm and palm in one piece; the wrist bends softly ----
    fa = [
        (-L2 - 0.036, 0.024, 0.024, E),
        (-L2 - 0.020, 0.046, 0.045, E),
        (-L2 + 0.028, 0.0595, 0.057, E),
        (-L2 + 0.085, 0.0575, 0.053, E),
        (-L2 + 0.148, 0.0460, 0.0395, E),
    ]
    rings = [oval(Vector((0, y, 0)), I, rx, rz, 8, ph) for y, rx, rz, _ in fa]
    W = [{E: 1}] * len(fa)
    cols = [SKIN] * len(fa)

    def palm(y, al, ar, t, b, arch=0, skew=0):
        """eight points, same order as oval(): from the little-finger side, over the back, to the thumb side"""
        c = [
            (ar, 0.30 * t),
            (ar * 0.52, t + arch * 0.6),
            (-al * 0.45, t + arch),
            (-al, 0.34 * t),
            (-al, -0.38 * b),
            (-al * 0.50, -b),
            (ar * 0.50, -b * 0.95),
            (ar, -0.34 * b),
        ]
        return [m(Vector((x, y + skew * (0.5 - 0.5 * x / ar if x > 0 else 0.5 + 0.25 * x / al), z))) for x, z in c]

    P = [
        (-0.022, 0.0400, 0.0400, 0.0325, 0.0325, 0, 0, {E: 0.5, H: 0.5}),
        (0.018, 0.0500, 0.0470, 0.0330, 0.0360, 0.002, 0, {H: 1}),
        (0.056, 0.0665, 0.0605, 0.0320, 0.0380, 0.004, 0, {H: 1}),
        (0.094, 0.0705, 0.0655, 0.0275, 0.0300, 0.005, 0.006, {H: 1}),
        (0.113, 0.0660, 0.0610, 0.0190, 0.0200, 0.004, 0.010, {H: 1}),
    ]
    pr = [palm(*p[:7]) for p in P]
    if sx < 0:
        pr = [[r[(11 - i) % 8] for i in range(8)] for r in pr]  # keep the same starting corner after mirroring
    under = [SKIN] * 8
    for i in range(8):
        zs = (pr[2][i].z + pr[2][(i + 1) % 8].z) / 2
        under[i] = PALE if zs < -0.02 else SKIN
    rings += pr
    W += [p[7] for p in P]
    cols = [SKIN] * (len(fa) - 1) + [SKIN, under, under, under, [WARM if c == SKIN else c for c in under]]
    add_faces(rings, cols, W, 1, g, capcol=WARM)
    # ---- fingers ----
    for k in range(4):
        a, b_ = 'f%da_%s' % (k + 1, n), 'f%db_%s' % (k + 1, n)
        M = Matrix.Rotation(math.radians(FA[k]) * sx, 3, 'Z')
        o = m((FX[k], FY[k], FZ[k]))
        r = FR[k]
        L = FL[k]
        bone(a, H, o)
        bone(b_, a, o + M @ Vector((0, L * 0.47, 0)))
        S = [
            (-0.030, 0.92, 0.95, {H: 1}),
            (0.004, 1.02, 1.05, {H: 0.5, a: 0.5}),
            (L * 0.47, 1.0, 1.04, {a: 0.5, b_: 0.5}),
            (L * 0.80, 0.93, 0.95, {b_: 1}),
            (L * 0.955, 0.70, 0.70, {b_: 1}),
            (L, 0.34, 0.34, {b_: 1}),
        ]
        add_faces(
            [oval(o + M @ Vector((0, y, 0)), M, r * x, r * z, 6, 0) for y, x, z, _ in S], [SKIN, SKIN, SKIN, WARM, WARM], [s[3] for s in S], 1, g
        )
    # ---- thumb with the soft pad at its base ----
    a, b_ = 'ta_' + n, 'tb_' + n
    o = m(TB)
    d = m(TD)
    M = Vector((0, 1, 0)).rotation_difference(d).to_matrix()
    bone(a, H, o)
    bone(b_, a, o + d * TL[0])
    S = [
        (-0.030, 0.0240, 0.0230, {H: 1}),
        (0.004, 0.0270, 0.0265, {H: 0.6, a: 0.4}),
        (TL[0], 0.0205, 0.0210, {a: 0.5, b_: 0.5}),
        (TL[0] + TL[1] * 0.62, 0.0195, 0.0190, {b_: 1}),
        (TL[0] + TL[1] * 0.93, 0.0140, 0.0140, {b_: 1}),
        (TL[0] + TL[1], 0.0065, 0.0065, {b_: 1}),
    ]
    add_faces([oval(o + d * y, M, rx, rz, 6, 0) for y, rx, rz, _ in S], [SKIN, SKIN, SKIN, WARM, WARM], [s[3] for s in S], 1, g)


side('R')
side('L')
ao = B.occlusion(G, k=0.62, dist=0.060, n=128)
# ---- mesh, rig, export ----
ad = bpy.data.armatures.new('HandRig')
ro = bpy.data.objects.new('HandRig', ad)
sc = bpy.context.scene
sc.collection.objects.link(ro)
bpy.context.view_layer.objects.active = ro
ro.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for n in BONES:
    e = ad.edit_bones.new(n)
    e.head = HEAD[n]
    e.tail = HEAD[n] + Vector((0, 0.03, 0))
    e.roll = 0
    if PAR[n]:
        e.parent = ad.edit_bones[PAR[n]]
bpy.ops.object.mode_set(mode='OBJECT')
for b in ad.bones:
    assert (b.matrix_local.to_3x3() - Matrix.Identity(3)).median_scale < 1e-4 or max(
        abs(x) for r in (b.matrix_local.to_3x3() - Matrix.Identity(3)) for x in r
    ) < 1e-5, b.name
me = bpy.data.meshes.new('Hands')
me.from_pydata(G.v, [], G.f)
ob = bpy.data.objects.new('Hands', me)
sc.collection.objects.link(ob)
for k, t in ((0, B.material('Shirt', lin('#FF8A34'))), (1, B.material('Body', (1, 1, 1)))):
    me.materials.append(t)
ca = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
me.color_attributes.active_color = ca
for p, c, mt in zip(me.polygons, G.fc, G.fm):
    p.use_smooth = False
    p.material_index = mt
    base = (c,) * 3 if isinstance(c, float) else lin(c)
    for li in p.loop_indices:
        a = ao[me.loops[li].vertex_index]
        ca.data[li].color = (base[0] * a, base[1] * a, base[2] * a, 1)
vg = {b: ob.vertex_groups.new(name=b) for b in BONES}
for i, w in enumerate(G.w):
    for b, x in w.items():
        vg[b].add([i], x, 'REPLACE')
ob.parent = ro
md = ob.modifiers.new('Rig', 'ARMATURE')
md.object = ro
bpy.ops.object.select_all(action='SELECT')
out = str(ROOT / 'public/models/hand.glb')
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    use_selection=True,
    export_normals=False,
    export_texcoords=False,
    export_vertex_color='ACTIVE',
    export_animations=False,
    export_rest_position_armature=True,
    export_def_bones=False,
)
d = open(out, 'rb').read()
nj = struct.unpack('<I', d[12:16])[0]
j = json.loads(d[20 : 20 + nj])
print(
    'GLB',
    len(d),
    'bytes  tris',
    sum(len(f) - 2 for f in G.f),
    'bones',
    len(BONES),
    'prims',
    [(p['material'], j['accessors'][p['indices']]['count'] // 3) for me_ in j['meshes'] for p in me_['primitives']],
    [m_['name'] for m_ in j['materials']],
)
print(
    [
        (n['name'], [round(x, 3) for x in n.get('rotation', [])], [round(x, 3) for x in n.get('translation', [])])
        for n in j['nodes']
        if n['name'] in ('root', 'arm_R', 'fore_R', 'hand_R', 'f1a_R', 'f1b_R', 'HandRig')
    ]
)
bpy.ops.wm.save_as_mainfile(filepath=str(HERE.parent / 'hand.blend'), compress=True)
