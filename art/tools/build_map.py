"""One map from its Python source to the two files the game loads:
public/models/<key>.glb and public/models/<key>_light.jpg

build_map.py gym              the real thing, about 5 minutes
build_map.py gym --draft      a grainier light in about a minute, for looking at shapes and colours
build_map.py gym --relight    reuse the last bake: only when LIGHT values changed, not the furniture

Steps: parts -> faces nobody can see are dropped -> every flat side gets its place in one 1024 lightmap
-> Cycles bakes the soft sky light and the light the sun bounces around -> denoise -> .glb with vertex colours.
The sun itself is not in the lightmap: the game draws it live, so that players and balloon cast real shadows."""

import sys, os, math, json, struct, time, argparse, importlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path[:0] = [str(HERE), str(HERE.parent / 'maps')]
import bpy, numpy as np, cv2
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon
import kit, denoise
from geo import lin

MODELS = ROOT / 'public' / 'models'
N = 1024
PAD = 2

# What a map gets for everything it doesn't set in its own LIGHT. These are the values of the approved living room.
DEFAULT = dict(
    sun=dict(dir=(-6, 19, 12), color='#FFE9C8', intensity=0.80),  # where the sun stands, seen from the middle of the floor
    sky=0.68,
    fill=0.40,
    saturation=0.40,  # soft light, extra light on the ceiling, how much colour the bounced light keeps
    windows=[],  # dict(wall='L', at=3.5): light comes in here; also y, w, h, power, color
    hemi=dict(sky='#F8ECE4', ground='#CFB5A2', intensity=1.0),  # lights the players and the balloon only
    hand=('#FFF0DC', '#C98850', 0.78),  # the same for the first-person hands
    background='#F2C48D',
    fog=(22, 62),
    preview=dict(pos=(12.4, 9.0, 7.6), look=(-2.6, 0.6, -3.4), fov=58),
)  # camera of the loading screen


def load(key):
    """the map's module and its full light settings"""
    SC = importlib.import_module(key)
    own = getattr(SC, 'LIGHT', {})
    LT = {**DEFAULT, **own}
    for k in ('sun', 'hemi', 'preview'):
        LT[k] = {**DEFAULT[k], **own.get(k, {})}
    x, _, z = LT['sun']['dir']
    kit.SUN_WALLS = ('L' if x < 0 else 'R' if x > 0 else '') + ('F' if z > 0 else 'B' if z < 0 else '')
    return SC, LT


def cache(key):
    d = HERE.parent / '.cache' / key
    d.mkdir(parents=True, exist_ok=True)
    return d


def tri(P):
    n = len(P)
    if n == 3:
        return [(0, 1, 2)]
    if n == 4:
        return [(0, 1, 2), (0, 2, 3)]
    q = (P[1] - P[0]).cross(P[2] - P[0])
    nn = Vector((0, 0, 0))
    for i in range(n):
        a, b = P[i], P[(i + 1) % n]
        nn += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
    out = []
    for t in tessellate_polygon([P]):
        c = (P[t[1]] - P[t[0]]).cross(P[t[2]] - P[t[0]])
        out.append(t if c.dot(nn) > 0 else (t[0], t[2], t[1]))
    return out


def dirs(n):
    o = []
    for i in range(n):
        z = 1 - (i + 0.5) / n * 0.97
        r = math.sqrt(1 - z * z)
        a = i * 2.399963
        o.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    return o


# ---------- faces nobody can see ----------
def prepare(SC):
    t0 = time.time()
    P = SC.build()
    for p in P:
        p.W = [p.M @ v for v in p.V]
        p.R = p.M.to_3x3().normalized()
        p.keep = [True] * len(p.F)

    def tree(gs):
        V = []
        F = []
        for p in P:
            if p.grp in gs and p.bake:
                b = len(V)
                V += p.W
                F += [[b + i for i in f] for f in p.F]
        return BVHTree.FromPolygons(V, F)

    TR = {'Shell': tree(('Shell', 'Room')), 'Room': tree(('Shell', 'Room')), 'RoomExtra': tree(('Shell', 'Room', 'RoomExtra'))}
    D = dirs(26)
    Z = Vector((0, 0, 1))
    cut = 0
    for p in P:
        if not p.bake or p.uv in ('ceil', 'floor'):
            continue
        for k, f in enumerate(p.F):
            Q = [p.W[i] for i in f]
            n = Vector((0, 0, 0))
            for i in range(len(Q)):
                a, b = Q[i], Q[(i + 1) % len(Q)]
                n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
            n.normalize()
            c = sum(Q, Vector()) / len(Q)
            if n.y < -0.5 and c.y < 0.3:
                p.keep[k] = False
                cut += 1
                continue
            q = Z.rotation_difference(n)
            see = 0
            for s in [c] + [c.lerp(v, 0.82) for v in Q]:
                for d in D:
                    d = q @ d
                    h = TR[p.grp].ray_cast(s + n * 0.004, d, 60)
                    if h[0] is None or (h[1].dot(d) < 0 and h[3] > 0.32):
                        see += 1
                if see >= 3:
                    break
            if see < 3:
                p.keep[k] = False
                cut += 1
    print('hidden faces dropped', cut, '%.1fs' % (time.time() - t0))
    return P


# ---------- the lightmap: one island per flat side ----------
AX = {'floor': (0, 2), 'ceil': (0, 2), 'wallB': (0, 1), 'wallF': (0, 1), 'wallL': (2, 1), 'wallR': (2, 1)}


def axis(p, f):
    Q = [p.V[i] for i in f]
    n = Vector((0, 0, 0))
    for i in range(len(Q)):
        a, b = Q[i], Q[(i + 1) % len(Q)]
        n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
    k = max(range(3), key=lambda i: abs(n[i]))
    return k, (1 if n[k] > 0 else -1)


def islands(P):
    I = {}
    for ip, p in enumerate(P):
        p.id = ip
        if not p.bake:
            continue
        for k, f in enumerate(p.F):
            if not p.keep[k]:
                continue
            if isinstance(p.uv, str):
                key = p.uv
                a, b = AX[key]
                pts = [(p.W[i][a], p.W[i][b]) for i in f]
            else:
                ax, s = axis(p, f)
                key = (ip, ax, s)
                pts = [(p.V[i][(ax + 1) % 3], p.V[i][(ax + 2) % 3]) for i in f]
            e = I.setdefault(key, [9e9, 9e9, -9e9, -9e9, {'floor': 1.0, 'ceil': 0.45}.get(key, 0.72) if isinstance(p.uv, str) else p.dens])
            for u, v in pts:
                e[0] = min(e[0], u)
                e[1] = min(e[1], v)
                e[2] = max(e[2], u)
                e[3] = max(e[3], v)
    return I


def pack(I):
    from rectpack import newPacker, PackingMode, PackingBin, SkylineBlWm

    keys = list(I)
    lo, hi = 8.0, 30.0
    best = None
    for it in range(9):
        d = (lo + hi) / 2
        pk = newPacker(mode=PackingMode.Offline, bin_algo=PackingBin.BBF, pack_algo=SkylineBlWm, rotation=True)
        pk.add_bin(N, N)
        for i, k in enumerate(keys):
            e = I[k]
            pk.add_rect(max(1, math.ceil((e[2] - e[0]) * d * e[4])) + 2 * PAD + 1, max(1, math.ceil((e[3] - e[1]) * d * e[4])) + 2 * PAD + 1, i)
        pk.pack()
        r = pk.rect_list()
        if len(r) == len(keys):
            best = (d, {keys[q[5]]: q[1:5] for q in r})
            lo = d
        else:
            hi = d
    print('texels per metre', round(best[0], 2), 'islands', len(keys))
    return best


def uvmap(I, PK, key, u, v):
    d, R = PK
    e = I[key]
    x, y, w, h = R[key]
    s = d * e[4]
    u = min(max(u, e[0]), e[2])
    v = min(max(v, e[1]), e[3])
    W0 = max(1, math.ceil((e[2] - e[0]) * s)) + 2 * PAD + 1
    a = (u - e[0]) * s + PAD + 0.5
    b = (v - e[1]) * s + PAD + 0.5
    if w != W0:
        a, b = b, a
    return (x + a) / N, (y + b) / N


def corner_uv(P, I, PK, p, f, k):
    if p.uv is None and p.bake:
        ax, s = axis(p, f)
        return [uvmap(I, PK, (p.id, ax, s), p.V[i][(ax + 1) % 3], p.V[i][(ax + 2) % 3]) for i in f]
    if isinstance(p.uv, str):
        a, b = AX[p.uv]
        return [uvmap(I, PK, p.uv, p.W[i][a], p.W[i][b]) for i in f]
    if p.uv is None:
        return [(0, 0)] * len(f)
    q = p.uv
    inv = q.M.inverted()
    L = [inv @ p.W[i] for i in f]
    n = (L[1] - L[0]).cross(L[2] - L[0])
    ax = max(range(3), key=lambda i: abs(n[i]))
    s = 1 if n[ax] > 0 else -1
    if (q.id, ax, s) not in I:
        print('no parent island', p.name, q.name, ax, s)
        return [(0, 0)] * len(f)
    return [uvmap(I, PK, (q.id, ax, s), v[(ax + 1) % 3], v[(ax + 2) % 3]) for v in L]


def gather(P, I, PK, grp, baked=None):
    """triangle soup per group: positions, colours, uvs"""
    X = []
    C = []
    U = []
    for p in P:
        if p.grp != grp or (baked is not None and p.bake != baked):
            continue
        for k, f in enumerate(p.F):
            if not p.keep[k]:
                continue
            uv = corner_uv(P, I, PK, p, f, k) if grp != 'RoomGlow' else [(0, 0)] * len(f)
            c = lin(p.C[k])
            for t in tri([p.W[i] for i in f]):
                X += [p.W[f[i]][:] for i in t]
                U += [uv[i] for i in t]
                C += [c] * 3
    return np.array(X, np.float32).reshape(-1, 3), np.array(C, np.float32).reshape(-1, 3), np.array(U, np.float32).reshape(-1, 2)


# ---------- bake ----------
def bobj(name, X, C, U):
    n = len(X)
    me = bpy.data.meshes.new(name)
    V = np.stack([X[:, 0], -X[:, 2], X[:, 1]], 1)
    me.from_pydata(V.tolist(), [], np.arange(n).reshape(-1, 3).tolist())
    me.update()
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    ca.data.foreach_set('color', np.concatenate([C, np.ones((n, 1), np.float32)], 1).ravel())
    uv = me.uv_layers.new(name='UVMap')
    uv.data.foreach_set('uv', np.stack([U[:, 0], 1 - U[:, 1]], 1).ravel().astype(np.float32))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def bake(P, I, PK, LT, spp, sun_spp):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    cy = sc.cycles
    cy.device = 'CPU'
    cy.max_bounces = 6
    cy.diffuse_bounces = 5
    cy.use_denoising = False
    cy.use_adaptive_sampling = False
    sc.render.threads_mode = 'FIXED'
    sc.render.threads = os.cpu_count() or 2
    cy.sample_clamp_indirect = 0
    m = bpy.data.materials.new('Bake')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    d = nt.nodes.new('ShaderNodeBsdfDiffuse')
    a = nt.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'Col'
    nt.links.new(a.outputs[0], d.inputs[0])
    nt.links.new(d.outputs[0], o.inputs[0])
    tx = nt.nodes.new('ShaderNodeTexImage')
    OB = {}
    for g in ('Shell', 'Room', 'RoomExtra'):
        OB[g] = bobj(g, *gather(P, I, PK, g, True))
        OB[g].data.materials.append(m)
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND')
    bg.inputs[1].default_value = 0

    def area(name, loc, rot, sx, sy, rad, col):
        l = bpy.data.lights.new(name, 'AREA')
        l.shape = 'RECTANGLE'
        l.size = sx
        l.size_y = sy
        l.energy = rad * math.pi * sx * sy
        l.color = col
        ob = bpy.data.objects.new(name, l)
        ob.location = loc
        ob.rotation_euler = rot
        sc.collection.objects.link(ob)
        return ob

    sky = [area('ceiling', (0, 0, 9.65), (0, 0, 0), 25, 19, 1.0, (1.0, 0.97, 0.93))]
    for w_ in LT['windows']:  # Blender's x, y, z are the game's x, -z, y
        k, u, y, ww, hh, pw, cl = (
            w_['wall'],
            w_['at'],
            w_.get('y', 5.2),
            w_.get('w', 5.0),
            w_.get('h', 3.8),
            w_.get('power', 3.2),
            w_.get('color', (0.86, 0.95, 1.0)),
        )
        q = math.pi / 2
        loc, rot, sx, sy = {
            'L': ((-12.45, u, y), (0, -q, 0), hh, ww),
            'R': ((12.45, -u, y), (0, q, 0), hh, ww),
            'B': ((u, 9.45, y), (-q, 0, 0), ww, hh),
            'F': ((-u, -9.45, y), (q, 0, 0), ww, hh),
        }[k]
        sky.append(area('window', loc, rot, sx, sy, pw, cl))
    s = bpy.data.lights.new('sun', 'SUN')
    s.energy = math.pi
    h = LT['sun']['color'].lstrip('#')
    s.color = [round(int(h[i : i + 2], 16) / 255, 3) for i in (0, 2, 4)]
    s.angle = 0.02
    dx, dy, dz = LT['sun']['dir']
    so = bpy.data.objects.new('sun', s)
    so.rotation_euler = Vector((dx, -dz, dy)).to_track_quat('Z', 'Y').to_euler()
    sc.collection.objects.link(so)
    res = {}
    for name, lights, flt, sp in (('sky', sky, {'DIRECT', 'INDIRECT'}, spp), ('sun', (so,), {'INDIRECT'}, sun_spp)):
        for l in (*sky, so):
            l.hide_render = l not in lights
        OB['Shell'].visible_shadow = name != 'sun'
        cy.samples = sp
        img = bpy.data.images.new('lm_' + name, N, N, alpha=True, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        tx.image = img
        nt.nodes.active = tx
        for tgt, vis in ((('Shell', 'Room'), ('Shell', 'Room')), (('RoomExtra',), ('Shell', 'Room', 'RoomExtra'))):
            t = time.time()
            bpy.ops.object.select_all(action='DESELECT')
            for g in OB:
                OB[g].hide_render = g not in vis
            for g in tgt:
                OB[g].select_set(True)
                bpy.context.view_layer.objects.active = OB[g]
            bpy.ops.object.bake(type='DIFFUSE', pass_filter=flt, use_clear=tgt[0] == 'Shell', margin=0)
            print('bake', name, tgt, '%.0fs' % (time.time() - t), flush=True)
        px = np.empty(N * N * 4, np.float32)
        img.pixels.foreach_get(px)
        res[name] = px.reshape(N, N, 4)[::-1].copy()
    return res


def fill(im, mask):
    """grow every island outwards, then smoothly fill what is left"""
    im = im.copy()
    m = mask.astype(np.float32)
    k = np.ones((3, 3), np.float32)
    for _ in range(PAD + 2):
        s = cv2.filter2D(m, -1, k, borderType=cv2.BORDER_CONSTANT)
        v = cv2.filter2D(im * m[..., None], -1, k, borderType=cv2.BORDER_CONSTANT)
        g = (m < 0.5) & (s > 0)
        im[g] = (v / np.maximum(s, 1e-6)[..., None])[g]
        m[g] = 1
    if (m < 0.5).any():
        a = im * m[..., None]
        b = m.copy()
        lv = [(a, b)]
        while min(a.shape[:2]) > 2:
            a = cv2.resize(a, (a.shape[1] // 2, a.shape[0] // 2), interpolation=cv2.INTER_AREA)
            b = cv2.resize(b, (b.shape[1] // 2, b.shape[0] // 2), interpolation=cv2.INTER_AREA)
            lv.append((a, b))
        c = lv[-1][0] / np.maximum(lv[-1][1], 1e-6)[..., None]
        for a, b in lv[-2::-1]:
            c = cv2.resize(c, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR)
            f = np.minimum(1, b * 4)[..., None]
            c = a / np.maximum(b, 1e-6)[..., None] * f + c * (1 - f)
        im[m < 0.5] = c[m < 0.5]
    return im


def clean(im, mask, PK):
    """AI denoiser: the big flat islands one by one, the small ones together"""
    out = denoise.run(fill(im, mask))
    for k, (x, y, w, h) in PK[1].items():
        if w * h < 6000:
            continue
        a = fill(im[y : y + h, x : x + w], mask[y : y + h, x : x + w])
        q = cv2.copyMakeBorder(a, 24, 24, 24, 24, cv2.BORDER_REFLECT_101 if min(w, h) > 25 else cv2.BORDER_REPLICATE)
        out[y : y + h, x : x + w] = denoise.run(q)[24 : 24 + h, 24 : 24 + w]
    return out


# ---------- light map ----------
def light(PK, res, LT, path, q=88):
    """writes the lightmap, returns how bright the game has to show it"""
    mask = res['sky'][..., 3] > 0.5
    A = clean(res['sky'][..., :3], mask, PK)
    B = clean(res['sun'][..., :3], mask, PK)
    L = A * LT['sky'] + B * LT['sun']['intensity']
    g = L @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    L = g[..., None] * (1 - LT['saturation']) + L * LT['saturation']
    x, y, w, h = PK[1]['ceil']
    L[y : y + h, x : x + w] += LT['fill'] * np.array([1, 0.985, 0.95], np.float32)
    v = L[mask]
    print('light percentiles', np.percentile(v, [1, 5, 25, 50, 75, 95, 99, 99.9]).round(3))
    sc = float(np.ceil(np.percentile(v.max(1), 99.95) * 20) / 20)
    L = fill(L, mask)
    L = np.clip(L / sc, 0, 1)
    e = np.where(L <= 0.0031308, L * 12.92, 1.055 * L ** (1 / 2.4) - 0.055)
    cv2.imwrite(
        str(path),
        (e[..., ::-1] * 255 + 0.5).astype(np.uint8),
        [cv2.IMWRITE_JPEG_QUALITY, q, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444],
    )
    print('lightMapIntensity', sc, 'jpg', os.path.getsize(path) // 1024, 'KB')
    return sc


# ---------- .glb ----------
def glb(path, nodes, mats, extras=None):
    """nodes: [(name, X, C(linear 0-1), U or None, material index, children?, translation)]"""
    B = bytearray()
    views = []
    acc = []
    meshes = []
    js = []
    info = {}

    def put(a, target):
        while len(B) % 4:
            B.append(0)
        views.append({'buffer': 0, 'byteOffset': len(B), 'byteLength': a.nbytes, 'target': target})
        B.extend(a.tobytes())
        return len(views) - 1

    for nd in nodes:
        name, X, C, U, mi = nd[:5]
        c8 = np.concatenate([np.clip(np.round(C * 255), 0, 255), np.full((len(C), 1), 255)], 1).astype(np.uint8)
        rows = [np.round(X, 4).astype(np.float32).view(np.uint8).reshape(len(X), -1), c8]
        if U is not None:
            u16 = np.clip(np.round(U * 65535), 0, 65535).astype(np.uint16)
            rows.append(u16.view(np.uint8).reshape(len(X), -1))
        key = np.ascontiguousarray(np.concatenate(rows, 1))
        _, first, inv = np.unique(key.view(np.dtype((np.void, key.shape[1]))).ravel(), return_index=True, return_inverse=True)
        order = np.argsort(np.argsort(first))
        idx = order[inv.ravel()]
        first = np.sort(first)
        T = idx.reshape(-1, 3)
        T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
        X_ = np.round(X[first], 4).astype(np.float32)
        at = {}
        acc.append(
            {
                'bufferView': put(X_, 34962),
                'componentType': 5126,
                'count': len(X_),
                'type': 'VEC3',
                'min': X_.min(0).tolist(),
                'max': X_.max(0).tolist(),
            }
        )
        at['POSITION'] = len(acc) - 1
        acc.append({'bufferView': put(c8[first], 34962), 'componentType': 5121, 'normalized': True, 'count': len(X_), 'type': 'VEC4'})
        at['COLOR_0'] = len(acc) - 1
        if U is not None:
            acc.append({'bufferView': put(u16[first], 34962), 'componentType': 5123, 'normalized': True, 'count': len(X_), 'type': 'VEC2'})
            at['TEXCOORD_0'] = len(acc) - 1
        ty = np.uint16 if len(X_) < 65535 else np.uint32
        acc.append(
            {'bufferView': put(T.astype(ty).ravel(), 34963), 'componentType': 5123 if ty is np.uint16 else 5125, 'count': T.size, 'type': 'SCALAR'}
        )
        meshes.append({'name': name, 'primitives': [{'attributes': at, 'indices': len(acc) - 1, 'material': mi}]})
        n = {'name': name, 'mesh': len(meshes) - 1}
        if len(nd) > 6 and nd[6]:
            n['translation'] = list(nd[6])
        js.append(n)
        info[name] = (len(T), len(X_))
    par = {nd[0]: nd[5] for nd in nodes if len(nd) > 5 and nd[5]}
    ix = {n['name']: i for i, n in enumerate(js)}
    for c, p in par.items():
        js[ix[p]].setdefault('children', []).append(ix[c])
    while len(B) % 4:
        B.append(0)
    doc = {
        'asset': {'version': '2.0', 'generator': 'Balloon Up'},
        'scene': 0,
        'scenes': [{'nodes': [i for i, n in enumerate(js) if n['name'] not in par]}],
        'nodes': js,
        'meshes': meshes,
        'materials': mats,
        'accessors': acc,
        'bufferViews': views,
        'buffers': [{'byteLength': len(B)}],
    }
    if extras:
        doc['scenes'][0]['extras'] = extras  # three.js puts these in scene.userData
    if any('extensions' in m for m in mats):
        doc['extensionsUsed'] = ['KHR_materials_unlit']
    j = json.dumps(doc, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(
        struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(B))
        + struct.pack('<II', len(j), 0x4E4F534A)
        + j
        + struct.pack('<II', len(B), 0x004E4942)
        + bytes(B)
    )
    print(os.path.basename(path), os.path.getsize(path) // 1024, 'KB', info)
    return info


MATS = [
    {'name': 'Baked', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.92}},
    {'name': 'Glow', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}, 'extensions': {'KHR_materials_unlit': {}}},
]


def export(path, P, I, PK, LT, sc):
    num = lambda h: int(h.lstrip('#'), 16)
    s, h, v = LT['sun'], LT['hemi'], LT['preview']
    light = {
        'lightMapIntensity': round(sc, 3),
        'sun': {'color': num(s['color']), 'intensity': s['intensity'], 'dir': list(s['dir'])},
        'hemi': {'sky': num(h['sky']), 'ground': num(h['ground']), 'intensity': h['intensity']},
        'hand': [num(LT['hand'][0]), num(LT['hand'][1]), LT['hand'][2]],
        'background': num(LT['background']),
        'fog': list(LT['fog']),
        'preview': {'pos': list(v['pos']), 'look': list(v['look']), 'fov': v['fov']},
    }
    nodes = []
    for g in ('Shell', 'Room', 'RoomExtra', 'RoomGlow'):
        X, C, U = gather(P, I, PK, g)
        if len(X):
            nodes.append((g, X, C, None if g == 'RoomGlow' else U, 1 if g == 'RoomGlow' else 0))
    return glb(path, nodes, MATS, {'light': light})


if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('key')
    a.add_argument('--samples', type=int, default=96)
    a.add_argument('--draft', action='store_true')
    a.add_argument('--relight', action='store_true')
    a = a.parse_args()
    t0 = time.time()
    SC, LT = load(a.key)
    P = prepare(SC)
    I = islands(P)
    PK = pack(I)
    npz = cache(a.key) / 'bake.npz'
    spp = 8 if a.draft else a.samples
    if a.relight and npz.exists():
        res = dict(np.load(npz))
    else:
        res = bake(P, I, PK, LT, spp, max(8 if a.draft else 24, spp // 2))
        np.savez_compressed(npz, **res)
    sc = light(PK, res, LT, MODELS / f'{a.key}_light.jpg')
    export(MODELS / f'{a.key}.glb', P, I, PK, LT, sc)
    print('done in %.0f s' % (time.time() - t0), '(draft: build it again without --draft before committing)' if a.draft else '')
