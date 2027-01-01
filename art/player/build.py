"""The player: body, hair, skeleton and moves -> public/models/player.glb and art/player.blend     bash art/tools/map.sh player"""

import sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))
import bpy, math, json, struct, os
import numpy as np
from mathutils import Vector, Matrix, Quaternion

bpy.ops.wm.read_factory_settings(use_empty=True)
import model as m, rig, clips, looks
from rig import solve

FPS = 60
sc = bpy.context.scene
sc.render.fps = FPS
G = m.body()
rig.set_shoes(G)
import importlib

importlib.reload(clips)
ro = m.armature()
skin = rig.Skin(G)
mats = {0: m.material('Shirt', m.lin(m.SHIRT)), 1: m.material('Body', (1, 1, 1)), 2: m.material('Hair', m.lin('#5A3524'), True)}
made = {nm: make() for nm, make in looks.PARTS.items()}
for nm, P in made.items():
    if nm.startswith('Hair'):
        ao = m.occlusion(P, k=0.62, dist=0.085, n=64)
    else:
        near = m.Geo()
        for other in looks.AROUND.get(nm, ()):
            b = len(near.v)
            near.v += made[other].v
            near.f += [[b + i for i in f] for f in made[other].f]
        ao = m.occlusion(P, extra=near)
    m.mesh(nm, P, ao, mats, ro)
    print(nm, 'triangles', sum(len(f) - 2 for f in P.f))
O = {b: ro.data.bones[b].matrix_local.to_quaternion() for b in m.ORDER}


def lag(fn, dur, loop, path):
    """curls trail behind the head on a soft spring: how far (in head space) they are left behind, capped so they never leave the scalp"""
    n = round(dur * FPS)
    sub = 4
    dt = 1 / FPS / sub
    k, cd = 720.0, 20.0
    tip = Vector((0, 0, 0.10))
    H = {}
    out = []

    def hd(i):
        key = i % n if loop else min(max(i, 0), n)
        if key not in H:
            t = key / FPS
            L, P, _ = solve(fn(min(t, dur)))
            H[key] = Matrix.Translation(Vector(path(t)) if path else Vector()) @ P['head'] @ Matrix.Translation(m.J['hair'] - m.J['head'])
        return H[key]

    pre = n * max(1, math.ceil(60 / n)) if loop else 0
    x = hd(0) @ tip
    v = Vector()
    for i in range(-pre, n + 1):
        A, B = hd(i), hd(i + 1)
        d = A.to_3x3().normalized().transposed() @ (x - A @ tip)
        l = d.length
        d = d * (0.034 * math.tanh(l / 0.034) / l) if l > 1e-6 else d
        if i >= 0:
            out.append(d)
        a, c = A @ tip, B @ tip
        for s in range(sub):
            v += ((a.lerp(c, (s + 1) / sub) - x) * k - (v - (c - a) * FPS * 0.4) * cd) * dt
            x += v * dt
    return out


report = {}
data = {}
for name, (fn, dur, loop, path) in clips.CLIPS.items():
    n = round(dur * FPS)
    hq = lag(fn, dur, loop, path)
    fr = []
    mz = []
    low = {}
    for i in range(n + 1):
        t = i / FPS
        L, P, w = solve(fn(min(t, dur)))
        if w:
            report.setdefault(name, {}).setdefault('reach', []).append((round(t, 3), w))
        _, q_, s = L['hair']
        L['hair'] = (hq[i], q_, s)
        fr.append(L)
        v = skin.pose(P)
        py = path(t)[2] if path else 0
        k = v[:, 2].argmin()
        mz.append(round(float(v[k, 2] + py), 3))
        low[i] = skin.main[k]
    data[name] = fr
    report.setdefault(name, {})['minz'] = (min(mz), low[mz.index(min(mz))], round(mz.index(min(mz)) / FPS, 3))
    report[name]['z'] = mz
# ---- bake to Blender actions ----
ad = ro.animation_data_create()
for name, fr in data.items():
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    slot = act.slots.new(id_type='OBJECT', name='PlayerRig')
    st = act.layers.new('Base').strips.new(type='KEYFRAME')
    cb = st.channelbag(slot, ensure=True)
    step = {'Idle': 4, 'Charge': 2, 'Fall': 2}.get(name, 1)
    idx = list(range(0, len(fr), step))
    idx += [] if idx[-1] == len(fr) - 1 else [len(fr) - 1]
    N = len(idx)
    for b in m.ORDER:
        o = O[b]
        oi = o.inverted()
        locs = []
        rots = []
        scs = []
        prev = None
        for i_ in idx:
            l, q, s = fr[i_][b]
            locs.append(oi @ l)
            r = oi @ q @ o
            if prev is not None and r.dot(prev) < 0:
                r.negate()
            prev = r
            rots.append(r)
            a = o.to_matrix().transposed() @ Matrix.Diagonal(s) @ o.to_matrix()
            scs.append((a[0][0], a[1][1], a[2][2]))
        g = cb.groups.new(b)
        for path_, arr, k, rest in (('location', locs, 3, (0, 0, 0)), ('rotation_quaternion', rots, 4, (1, 0, 0, 0)), ('scale', scs, 3, (1, 1, 1))):
            A = np.array([list(x) for x in arr])
            if b != 'root' and np.abs(A - np.array(rest)).max() < 1e-5:
                continue  # nothing moves: no track
            for i in range(k):
                fc = cb.fcurves.new(f'pose.bones["{b}"].{path_}', index=i)
                fc.group = g
                fc.keyframe_points.add(N)
                co = np.empty(2 * N)
                co[0::2] = idx
                co[1::2] = A[:, i]
                fc.keyframe_points.foreach_set('co', co)
                fc.keyframe_points.foreach_set('interpolation', [1] * N)
                fc.update()
    act.use_frame_range = True
    act.frame_start = 0
    act.frame_end = len(fr) - 1
    act.use_cyclic = clips.CLIPS[name][2]
ad.action = bpy.data.actions['Idle']
ad.action_slot = ad.action.slots[0]
sc.frame_start = 0
sc.frame_end = 96
for k, v in report.items():
    print(k, 'min z', v['minz'], 'reach', v.get('reach', '')[:3] if v.get('reach') else '')
bpy.ops.object.select_all(action='SELECT')
out = str(ROOT / 'public/models/player.glb')
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    use_selection=True,
    export_normals=False,
    export_texcoords=False,
    export_vertex_color='ACTIVE',
    export_animations=True,
    export_animation_mode='ACTIONS',
    export_force_sampling=False,
    export_optimize_animation_size=True,
    export_optimize_animation_keep_anim_armature=False,
    export_anim_single_armature=True,
    export_rest_position_armature=True,
    export_def_bones=False,
)
d = open(out, 'rb').read()
n = struct.unpack('<I', d[12:16])[0]
j = json.loads(d[20 : 20 + n])
print('GLB', len(d) // 1024, 'KB json', n // 1024, 'KB clips', [(a['name'], len(a['channels'])) for a in j['animations']])

# ---- source file for Blender: press Space to play, pick another move in the Action Editor ----
import bmesh

if len(sys.argv) <= 2:
    fl = bpy.data.meshes.new('Floor')
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=4)
    bm.to_mesh(fl)
    bm.free()
    fo = bpy.data.objects.new('Floor', fl)
    sc.collection.objects.link(fo)
    fm = bpy.data.materials.new('Floor')
    fm.use_nodes = True
    pb = next(x for x in fm.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    pb.inputs['Base Color'].default_value = (*m.lin('#C98850'), 1)
    pb.inputs['Roughness'].default_value = 0.9
    fm.diffuse_color = (*m.lin('#C98850'), 1)
    fl.materials.append(fm)
    fo.hide_select = True
    l = bpy.data.lights.new('Sun', 'SUN')
    l.energy = 3.2
    l.color = (1, 0.9, 0.74)
    lo = bpy.data.objects.new('Sun', l)
    lo.rotation_euler = (math.radians(40), math.radians(-18), math.radians(-20))
    sc.collection.objects.link(lo)
    c = bpy.data.cameras.new('Camera')
    c.lens = 50
    co = bpy.data.objects.new('Camera', c)
    co.location = (-3.0, -4.6, 1.75)
    co.rotation_euler = (Vector((0, 0, 0.85)) - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(co)
    sc.camera = co
    w = bpy.data.worlds.new('World')
    sc.world = w
    w.use_nodes = True
    bg = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND')
    bg.inputs[0].default_value = (*m.lin('#F2C48D'), 1)
    bg.inputs[1].default_value = 0.8
    sc.view_settings.view_transform = 'Standard'
    # he wears one of each; the eye icon next to a part in the Outliner swaps it for another
    worn = {}
    for name in looks.PARTS:
        o = bpy.data.objects[name]
        o.hide_render = worn.setdefault(name.split('_')[0], name) != name
        o.hide_set(o.hide_render)
    bpy.ops.object.select_all(action='DESELECT')
    ro.select_set(True)
    bpy.context.view_layer.objects.active = ro
    blend = str(HERE.parent / 'player.blend')
    bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True)
    print('blend', os.path.getsize(blend) // 1024, 'KB')
