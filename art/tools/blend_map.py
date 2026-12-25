"""The same map as a .blend to open in Blender: every piece of furniture is its own named object.     blend_map.py gym
It's for looking and planning. The game's files come from build_map.py, so changes belong in art/maps/<key>.py."""

import sys, os
import bpy
import build_map as BM, elements as EL
from geo import lin
from mathutils import Matrix, Vector

key = sys.argv[1]
SC, LT = BM.load(key)
P = list(SC.build())
out = BM.HERE.parent / getattr(SC, 'BLEND', key + '.blend')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0  # no .blend1 copies next to it
sc = bpy.context.scene
CV = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
mats = {}
g2b = lambda p: Vector((p[0], -p[2], p[1]))


def mat(h, glow=False):
    if (h, glow) not in mats:
        m = bpy.data.materials.new(('Glow ' if glow else '') + h)
        m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value = (*lin(h), 1)
        b.inputs['Roughness'].default_value = 0.9
        m.diffuse_color = (*lin(h), 1)
        if glow:
            b.inputs['Emission Color'].default_value = (*lin(h), 1)
            b.inputs['Emission Strength'].default_value = 1
        mats[(h, glow)] = m
    return mats[(h, glow)]


def col(n):
    c = bpy.data.collections.get(n) or bpy.data.collections.new(n)
    if c.name not in sc.collection.children:
        sc.collection.children.link(c)
    return c


def make(name, parts, c, off=Vector()):
    V = []
    F = []
    K = []
    ms = []
    for p in parts:
        b = len(V)
        V += [CV @ (p.M @ v) + off for v in p.V]
        for f, h in zip(p.F, p.C):
            m = mat(h, p.grp == 'RoomGlow')
            F.append([b + i for i in f])
            if m not in ms:
                ms.append(m)
            K.append(ms.index(m))
    lo = Vector([min(v[k] for v in V) for k in range(3)])
    hi = Vector([max(v[k] for v in V) for k in range(3)])
    o_ = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    me = bpy.data.meshes.new(name)
    me.from_pydata([v - o_ for v in V], [], F)
    for m in ms:
        me.materials.append(m)
    me.polygons.foreach_set('material_index', K)
    o = bpy.data.objects.new(name, me)
    o.location = o_
    col(c).objects.link(o)
    return o


for t in dict.fromkeys(p.tag for p in P):
    q = [p for p in P if p.tag == t]
    n = lambda *g: sum(p.grp in g for p in q)
    o = make(t, q, 'Free Play extras' if n('RoomExtra') else 'Walls and floor' if n('Shell') > n('Room') else 'Furniture')
    if t == P[0].tag:
        o.visible_shadow = False  # the walls let the sun in
o = make('Balloon', EL.take(EL.balloon), 'Balloon', Vector((0, 0, 4)))
o.hide_render = True
l = bpy.data.lights.new('Sun', 'SUN')
l.energy = 2.5
l.color = lin(LT['sun']['color'])
so = bpy.data.objects.new('Sun', l)
d = g2b(LT['sun']['dir'])
so.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
so.location = d
sc.collection.objects.link(so)
w = bpy.data.worlds.new('World')
sc.world = w
w.use_nodes = True
bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs[0].default_value = (1, 0.86, 0.74, 1)
bg.inputs[1].default_value = 0.8
v = LT['preview']
c = bpy.data.cameras.new('Camera')
c.sensor_fit = 'VERTICAL'
c.angle = v['fov'] * BM.math.pi / 180
co = bpy.data.objects.new('Camera', c)
co.location = g2b(v['pos'])
co.rotation_euler = (g2b(v['look']) - co.location).to_track_quat('-Z', 'Y').to_euler()
sc.collection.objects.link(co)
sc.camera = co
sc.view_settings.view_transform = 'Standard'
bpy.ops.wm.save_as_mainfile(filepath=str(out), compress=True)
print(out.relative_to(BM.ROOT), os.path.getsize(out) // 1024, 'KB', len(bpy.data.objects), 'objects')
