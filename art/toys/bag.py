"""A punching bag on a chain that hits back. Zero is the ceiling, the middle of the hook; the face looks towards z."""

from kit import *
from build_toy import node

TOP, LOW, RAD = -4.75, -7.62, 0.66  # the bag itself: 2.4 to 5.25 above the floor
TAPE = '#FFF4E2'


def hook():
    lathe('plate', 'x', 0, -0.12, 0, [(0.46, 0), (0.46, 0.08), (0.30, 0.12)], NAVY, 10)
    for i in range(4):
        a = i * pi / 2 + pi / 4
        lathe('bolt', 'x', 0.33 * math.cos(a), -0.17, 0.33 * math.sin(a), [(0.05, 0), (0.05, 0.06)], YEL, 6)
    lathe('eye', 'x', 0, -0.34, 0, [(0.09, 0), (0.15, 0.08), (0.15, 0.16), (0.09, 0.24)], NAVY, 8)


def link(y, turn, col='#8D97A8'):
    """one link: a narrow frame of four bars"""
    M = T(0, y, 0, yaw=turn)
    for s in (-1, 1):
        box('side', 'x', s * 0.075, -0.17, 0, 0.05, 0.34, 0.05, col, 0, M=M)
        box('end', 'x', 0, s * 0.165 - 0.025, 0, 0.10, 0.05, 0.05, col, 0, M=M)


def chain():
    n = 13
    y0, y1 = -0.42, TOP + 0.72
    for i in range(n):
        link(y0 + (y1 - y0) * i / (n - 1), (i % 2) * pi / 2)
    lathe('ring', 'x', 0, y1 - 0.30, 0, [(0.07, 0), (0.17, 0.05), (0.17, 0.12), (0.07, 0.17)], YEL, 8)


def bag():
    # four straps from the ring down to the rim
    for i in range(4):
        a = i * pi / 2 + pi / 4
        M = T(0, TOP + 0.50, 0, yaw=a) @ Matrix.Rotation(0.86, 4, 'Z')
        box('strap', 'x', 0, -0.78, 0, 0.055, 0.80, 0.13, NAVY, 0.015, M=M)
    h = TOP - LOW
    lathe(
        'leather',
        'x',
        0,
        LOW,
        0,
        [
            (0.40, 0),
            (0.58, 0.05),
            (RAD, 0.20),
            (RAD, 0.62),
            (RAD, 0.66),
            (RAD, h - 0.92),
            (RAD, h - 0.88),
            (RAD, h - 0.42),
            (RAD - 0.03, h - 0.16),
            (0.52, h - 0.03),
            (0.30, h),
        ],
        None,
        14,
        phase=pi / 14,
        colf=lambda q, i: NAVY if q in (-1, 0, 1) or q >= 8 else (YEL if q in (3, 5) else ('#E4503F' if q in (2, 6, 7) else RED)),
    )
    for y in (LOW + 0.60, TOP - 0.94):  # stitched bands
        lathe('band', 'x', 0, y, 0, [(RAD, 0), (RAD + 0.025, 0.02), (RAD + 0.025, 0.10), (RAD, 0.12)], YEL, 14, phase=pi / 14, caps=(False, False))
    for i in range(4):
        a = i * pi / 2 + pi / 4
        lathe('stud', 'x', 0.60 * math.sin(a), TOP - 0.24, 0.60 * math.cos(a), [(0.07, 0), (0.07, 0.10), (0.03, 0.13)], YEL, 6)
    # tape around an old tear at the back
    M = T(0, LOW + 1.75, 0, yaw=2.6)
    for r in (-0.6, 0.6):
        flat('tape', 'x', [(x, y, RAD + 0.012) for x, y in turned(rect(0, 0, 0.62, 0.13), r)], TAPE, (0, 0, 1), M)


def turned(pts, a):
    return [(x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)) for x, y in pts]


def on_bag(name, pts, col, u, y, lift=0.02):
    """a flat piece of tape, folded around the bag: u is the angle around it"""
    x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
    V = [Vector((math.sin(u + px / RAD) * (RAD + lift), y + py, math.cos(u + px / RAD) * (RAD + lift))) for px, py in pts]
    q = (V[1] - V[0]).cross(V[2] - V[0])
    f = list(range(len(V)))
    return Part(name, 'x', V, [f if q.dot(Vector((math.sin(u), 0, math.cos(u)))) > 0 else f[::-1]], col)


Y = LOW + 1.62  # the height of the eyes


def asleep():
    for s in (-1, 1):
        arc = [(-0.15, 0.04), (-0.08, -0.03), (0, -0.055), (0.08, -0.03), (0.15, 0.04)]
        for (a, b), (c, d) in zip(arc, arc[1:]):
            on_bag('lid', [(a, b - 0.03), (c, d - 0.03), (c, d + 0.03), (a, b + 0.03)], TAPE, s * 0.40, Y, 0.03)
    on_bag('mouth', rect(0, 0, 0.22, 0.055), TAPE, 0, Y - 0.40, 0.03)


def awake():
    for s in (-1, 1):
        on_bag('white', ngon(0, 0, 0.165, 10), TAPE, s * 0.40, Y, 0.03)
        on_bag('pupil', ngon(-s * 0.03, -0.01, 0.075, 8), '#1B2036', s * 0.40, Y, 0.045)
        on_bag('brow', turned(rect(0, 0, 0.40, 0.10), s * 0.42), NAVY, s * 0.38, Y + 0.17, 0.055)
    # teeth, clenched
    on_bag('lips', rect(0, 0, 0.56, 0.24), NAVY, 0, Y - 0.40, 0.03)
    for i in range(4):
        for j in range(2):
            on_bag('tooth', rect(-0.19 + i * 0.127, -0.05 + j * 0.10, 0.105, 0.082), TAPE, 0, Y - 0.40, 0.045)


def build():
    node('Hook', (0, 0, 0), hook)
    node('Chain', (0, -0.22, 0), chain)
    node('Bag', (0, TOP, 0), bag, parent='Chain')
    node('Asleep', (0, TOP, 0), asleep, parent='Bag', shade=0)
    node('Awake', (0, TOP, 0), awake, parent='Bag', shade=0)
