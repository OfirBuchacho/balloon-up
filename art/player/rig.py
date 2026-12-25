"""Pose solver: turns readable controls (hips, chest, hand/foot targets...) into bone transforms.
Arms never roll around their own axis: the upper arm and forearm only swing, and the palm turns at the wrist."""

import math
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from model import J, PAR, ORDER, D0, RREF, UP, FO, KN

D = math.radians
I3 = Matrix.Identity(3)
I4 = Matrix.Identity(4)


def Rx(a):
    return Matrix.Rotation(D(a), 3, 'X')


def Ry(a):
    return Matrix.Rotation(D(a), 3, 'Y')


def Rz(a):
    return Matrix.Rotation(D(a), 3, 'Z')


def rot(p, y=0, r=0):
    return Rz(y) @ Rx(p) @ Ry(r)  # pitch>0 leans forward, yaw>0 turns to its left, roll>0 leans to its left


OFF = {b: (J[b] - J[PAR[b]] if PAR[b] else J[b]) for b in ORDER}
L1 = (J['leg_R'] - J['shin_R']).length
L2 = (J['shin_R'] - J['foot_R']).length
SREF = {'R': Vector((-0.235, 0, 1.0)), 'L': Vector((0.235, 0, 1.0))}  # hand targets are measured from here (chest space)
BASE = dict(
    sq=1.0,
    hip=(0, 0, 0),
    hipr=(0, 0, 0),
    spn=(0, 0, 0),
    cst=(0, 0, 0),
    hed=(0, 0, 0),
    hai=(0, 0, 0),
    shR=(0, 0),
    shL=(0, 0),
    haR=(0.02, 0.02, -0.37),
    haL=(0.02, 0.02, -0.37),
    peR=(0.3, -1, 0),
    peL=(0.3, -1, 0),
    wrR=(0, 0, 0),
    wrL=(0, 0, 0),
    asR=1.0,
    asL=1.0,
    hsR=1.0,
    hsL=1.0,
    cuR=30.0,
    cuL=30.0,
    ftR=(0.11, 0, 0.09),
    ftL=(0.11, 0, 0.09),
    fpR=(0, 0, 0),
    fpL=(0, 0, 0),
    kpR=(0.1, 1, 0),
    kpL=(0.1, 1, 0),
)


def frame(z, x):
    y = z.cross(x).normalized()
    return Matrix((x, y, z)).transposed()


def ik(A, T, pole, l1, l2, sgn):
    v = T - A
    d = v.length
    mx = (l1 + l2) * 0.9995
    over = d / mx
    dirn = v.normalized() if d > 1e-6 else Vector((0, 0, -1))
    d = min(max(d, abs(l1 - l2) + 0.01), mx)
    hinge = pole.cross(dirn) * sgn
    hinge = hinge.normalized() if hinge.length > 1e-5 else Vector((1, 0, 0))
    pp = (pole - dirn * pole.dot(dirn)).normalized()
    a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    h = math.sqrt(max(0, l1 * l1 - a * a))
    K = A + dirn * a + pp * h
    E = A + dirn * d
    return (K - A).normalized(), (E - K).normalized(), hinge, over


def arc(a, b):
    return a.rotation_difference(b).to_matrix()


SHOE = {'R': None, 'L': None}


def set_shoes(G):
    for n in 'RL':
        SHOE[n] = [(v - J['foot_' + n], w.get('toe_' + n, 0)) for v, w in zip(G.v, G.w) if any(k in w for k in ('foot_' + n, 'toe_' + n))]


def lowest(n, Rf, bend):
    t = OFF['toe_' + n]
    Rt = Rf @ Rx(-bend)
    m = 9
    for v, w in SHOE[n]:
        z = (Rf @ v).z
        if w:
            z = z * (1 - w) + w * ((Rf @ t).z + (Rt @ (v - t)).z)
        m = min(m, z)
    return m


def chestvec(v, sd):
    return Vector((sd * v[0], -v[1], v[2]))


def solve(c):
    """returns local (loc,quat,scale) per bone in rest-aligned axes, posed matrices, and warnings"""
    Q = {}
    L = {}
    W = {}
    warn = []  # W: pure rotation (no scale) of every bone

    def put(b, loc=(0, 0, 0), R=I3, S=(1, 1, 1)):
        """R is the bone's rotation in character space"""
        par = PAR[b]
        Rl = (W[par].transposed() @ R) if par else R
        loc = Vector(loc)
        q = Rl.to_quaternion()
        L[b] = (loc, q, Vector(S))
        W[b] = R.copy()
        Q[b] = (Q[par] if par else I4) @ Matrix.Translation(OFF[b]) @ Matrix.LocRotScale(loc, q, Vector(S))

    s = c['sq']
    root = Matrix.Diagonal((s**-0.5, s**-0.5, s, 1))
    L['root'] = (Vector(), Quaternion(), Vector((s**-0.5, s**-0.5, s)))
    Q['root'] = I4.copy()
    W['root'] = I3.copy()
    x, f, u = c['hip']
    put('hips', (x, -f, u), rot(*c['hipr']))
    put('spine', R=W['hips'] @ rot(*c['spn']))
    put('chest', R=W['spine'] @ rot(*c['cst']))
    put('head', R=rot(*c['hed']))
    put('hair', c['hai'], W['head'])
    Rc = W['chest']
    info = {}
    for sd, n in ((-1, 'R'), (1, 'L')):
        up, fw = c['sh' + n]
        Rcl = Rz(-sd * fw) @ Ry(-sd * up)
        put('shoulder_' + n, R=Rc @ Rcl)
        k = c['as' + n]
        if 'ua' + n in c:  # arm given by directions: upper arm, forearm, palm
            d1 = chestvec(c['ua' + n], sd).normalized()
            d2 = chestvec(c['fa' + n], sd).normalized()
            pn = chestvec(c['pn' + n], sd)
            pn = (pn - d2 * pn.dot(d2)).normalized()
            fl = c['fl' + n]
            Rh = Matrix((pn.cross(-d2), pn, -d2)).transposed() @ Rx(fl)
        else:  # arm given by a hand target
            A = J['shoulder_' + n] - J['chest'] + Rcl @ OFF['arm_' + n]
            T = SREF[n] - J['chest'] + chestvec(c['ha' + n], sd)
            d1, d2, hinge, ov = ik(A, T, chestvec(c['pe' + n], sd), UP * k, FO * k, -1)
            fl, tw, si = c['wr' + n]
            R2 = frame(-d2, hinge)
            Rh = R2 @ Rz(sd * tw) @ Rx(fl) @ Ry(sd * si)
            pn = (R2 @ Rz(sd * tw)) @ Vector((0, 1, 0))
        info[n] = (d1, d2, pn, fl)
        Rcl_ = Rcl
        d0 = D0[n]
        R1 = Rc @ (Rcl_ @ arc(d0, Rcl_.transposed() @ d1))
        put('arm_' + n, R=R1, S=(k, k, k))
        dl = R1.transposed() @ (Rc @ d2)
        put('fore_' + n, R=R1 @ arc(d0, dl))
        h = c['hs' + n]
        Rhw = Rc @ Rh @ RREF[n].transposed()
        put('hand_' + n, R=Rhw, S=(h, h, h))
        put('fing_' + n, R=Rc @ Rh @ Rx(c['cu' + n]) @ RREF[n].transposed())
        A = Q['hips'] @ (OFF['leg_' + n])
        Rp = W['hips']
        o, f, u = c['ft' + n]
        kp = c['kp' + n]
        p, y, r = c['fp' + n]
        Rf = Rz(sd * y) @ Rx(p) @ Ry(r)
        bend = 0
        if SHOE[n]:
            gap = u + lowest(n, Rf, 0)
            near = 1 - max(0, min(1, (gap - 0.01) / 0.07))
            bend = max(0, min(46, p)) * near * c.get('tb', 1)
            u = max(u, 0.001 - lowest(n, Rf, bend))  # the toes stay flat while the heel lifts
        T = Vector((sd * o, -f, u))
        d1, d2, hinge, ov = ik(A, T, Rp @ Vector((sd * kp[0], -kp[1], kp[2])), L1, L2, 1)
        if ov > 1.02:
            warn.append(('leg' + n, round(ov, 3)))
        put('leg_' + n, R=frame(-d1, hinge))
        put('shin_' + n, R=frame(-d2, hinge))
        put('foot_' + n, R=Rf)
        put('toe_' + n, R=Rf @ Rx(-bend))
    solve.arms = info
    return L, {b: root @ Q[b] for b in ORDER}, warn


def dirs(c, n):
    """the arm of any pose as directions in chest space: (upper arm, forearm, palm normal, wrist flex)"""
    solve(c)
    d1, d2, pn, fl = solve.arms[n]
    sd = -1 if n == 'R' else 1
    f = lambda v: (sd * v.x, -v.y, v.z)
    return f(d1), f(d2), f(pn), fl


# ---------- keyed curves: smooth, no unwanted overshoot ----------
def curve(keys, t, start='flat', end='flat'):
    ts = [k[0] for k in keys]
    vs = [np.atleast_1d(np.asarray(k[1], float)) for k in keys]
    n = len(ts)
    if n == 1 or t <= ts[0]:
        r = vs[0]
    elif t >= ts[-1]:
        r = vs[-1]
    else:
        i = max(j for j in range(n - 1) if ts[j] <= t)
        h = ts[i + 1] - ts[i]
        x = (t - ts[i]) / h

        def sl(j):
            return (vs[j + 1] - vs[j]) / (ts[j + 1] - ts[j])

        def tan(j):
            if j == 0:
                return np.zeros_like(vs[0]) if start == 'flat' else sl(0)
            if j == n - 1:
                return np.zeros_like(vs[0]) if end == 'flat' else sl(n - 2)
            a, b = sl(j - 1), sl(j)
            h0, h1 = ts[j] - ts[j - 1], ts[j + 1] - ts[j]
            m = (a * h1 + b * h0) / (h0 + h1)
            lim = 3 * np.minimum(abs(a), abs(b))
            return np.where(a * b <= 0, 0, np.sign(m) * np.minimum(abs(m), lim))

        m0, m1 = tan(i), tan(i + 1)
        r = (2 * x**3 - 3 * x**2 + 1) * vs[i] + (x**3 - 2 * x**2 + x) * h * m0 + (-2 * x**3 + 3 * x**2) * vs[i + 1] + (x**3 - x**2) * h * m1
    return float(r[0]) if len(r) == 1 else tuple(float(q) for q in r)


# ---------- skin evaluation (for ground checks) ----------
class Skin:
    def __init__(s, G):
        s.v = np.array([[*v, 1] for v in G.v])
        s.W = np.zeros((len(G.v), len(ORDER)))
        for i, w in enumerate(G.w):
            t = sum(w.values())
            for b, x in w.items():
                s.W[i, ORDER.index(b)] = x / t
        s.main = [ORDER[k] for k in s.W.argmax(1)]

    def pose(s, P):
        out = np.zeros((len(s.v), 3))
        for k, b in enumerate(ORDER):
            w = s.W[:, k]
            idx = w > 0
            if idx.any():
                M = np.array(P[b] @ Matrix.Translation(-J[b]))
                out[idx] += w[idx, None] * (s.v[idx] @ M.T)[:, :3]
        return out
