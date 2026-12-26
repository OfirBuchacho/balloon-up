"""An alarm clock that jumps out of its skin. Zero is the table under its middle, the dial looks towards z."""

from kit import *
from build_toy import node

SHELL, SHELL2, STEEL, DARK = '#3FA9C9', '#2F8FAE', '#E3E8F0', '#2E3550'
MID = 0.98  # height of the middle of the dial


def body():
    lathe(
        'case',
        'x',
        0,
        MID,
        -0.30,
        [(0.52, 0), (0.70, 0.08), (0.74, 0.20), (0.74, 0.50), (0.68, 0.58)],
        None,
        16,
        axis='z',
        phase=pi / 16,
        colf=lambda q, i: SHELL2 if q in (0, 3) else SHELL,
    )
    lathe(
        'rim',
        'x',
        0,
        MID,
        0.24,
        [(0.74, 0), (0.76, 0.03), (0.76, 0.08), (0.66, 0.10), (0.62, 0.07)],
        YEL,
        16,
        axis='z',
        phase=pi / 16,
        caps=(False, False),
    )
    f = lambda pts, c, d: flat('dial', 'x', [(a, b + MID, 0.30 + d) for a, b in pts], c, (0, 0, 1))
    f(ngon(0, 0, 0.66, 16, pi / 16), CREAM, 0)
    for i in range(12):
        a = i * pi / 6
        big = i % 3 == 0
        M = T(0, MID, 0.304) @ Matrix.Rotation(a, 4, 'Z')
        flat('mark', 'x', [(x, y, 0) for x, y in rect(0, 0.53, 0.055 if big else 0.03, 0.13 if big else 0.08)], RED if big else DARK, (0, 0, 1), M)
    for s in (-1, 1):  # legs with round shoes
        M = T(s * 0.44, MID - 0.60, 0.0) @ Matrix.Rotation(s * 0.52, 4, 'Z')
        lathe('leg', 'x', 0, -0.38, 0, [(0.055, 0), (0.075, 0.42)], STEEL, 7, M=M, caps=(False, False))
        loft(
            'shoe',
            'x',
            [
                (s * 0.62, 0.10, -0.15, 0, 0),
                (s * 0.62, 0.10, -0.10, 0.12, 0.10),
                (s * 0.62, 0.10, 0.12, 0.14, 0.10),
                (s * 0.62, 0.085, 0.27, 0.10, 0.075),
                (s * 0.62, 0.08, 0.31, 0, 0),
            ],
            RED,
            8,
        )
    lathe('key', 'x', 0, MID, -0.44, [(0.05, 0), (0.05, 0.16)], STEEL, 6, axis='z')
    box('wing', 'x', 0, MID - 0.10, -0.47, 0.42, 0.20, 0.06, YEL, 0.02)
    # the arch over the bells
    n = 7
    P = [(0.46 * math.cos(pi * i / n), 0.36 * math.sin(pi * i / n)) for i in range(n + 1)]
    for (a, b), (c, d) in zip(P, P[1:]):
        L = math.hypot(c - a, d - b)
        box(
            'arch',
            'x',
            0,
            0,
            0,
            L + 0.03,
            0.06,
            0.10,
            STEEL,
            0.012,
            M=T((a + c) / 2, MID + 0.86 + (b + d) / 2, -0.02) @ Matrix.Rotation(math.atan2(d - b, c - a), 4, 'Z'),
        )


def bell(s):
    def f():
        M = T(s * 0.44, MID + 0.60, -0.02) @ Matrix.Rotation(-s * 0.58, 4, 'Z')
        lathe('stand', 'x', 0, -0.02, 0, [(0.04, 0), (0.04, 0.16)], STEEL, 6, M=M, caps=(False, False))
        lathe('bell', 'x', 0, 0.10, 0, [(0.30, 0), (0.31, 0.04), (0.27, 0.15), (0.16, 0.24), (0, 0.27)], YEL, 11, M=M, caps=(True, False))
        lathe('knob', 'x', 0, 0.36, 0, [(0.05, 0), (0.06, 0.04), (0, 0.09)], RED, 7, M=M, caps=(False, False))

    return f


def hammer():
    lathe('stick', 'x', 0, MID + 0.66, -0.02, [(0.03, 0), (0.03, 0.28)], STEEL, 6, caps=(False, False))
    lathe('head', 'x', -0.10, MID + 0.98, -0.02, [(0.07, 0), (0.085, 0.03), (0.085, 0.17), (0.07, 0.20)], DARK, 8, axis='x')


def hand(l, w, c, d):
    """points up, turns around zero"""
    return lambda: flat('hand', 'x', [(-w, -0.09, d), (w, -0.09, d), (w * 0.75, l * 0.8, d), (0, l, d), (-w * 0.75, l * 0.8, d)], c, (0, 0, 1))


def pin():
    lathe('pin', 'x', 0, MID, 0.31, [(0.055, 0), (0.055, 0.03), (0, 0.045)], RED, 8, axis='z', caps=(False, False))


def eyes(on):
    def f():
        for s in (-1, 1):
            if on:
                lathe('white', 'x', s * 0.24, MID + 0.20, 0.300, [(0.165, 0), (0.165, 0.02), (0.13, 0.045)], WHITE, 11, axis='z', caps=(False, True))
                flat('pupil', 'x', [(a, b, 0.350) for a, b in ngon(s * 0.23, MID + 0.20, 0.060, 8)], '#1B2036', (0, 0, 1))
            else:
                pts = [(-0.13, 0.02), (-0.065, -0.035), (0, -0.05), (0.065, -0.035), (0.13, 0.02)]
                for (a, b), (c, d) in zip(pts, pts[1:]):
                    x, y = s * 0.24, MID + 0.20
                    flat(
                        'lash',
                        'x',
                        [(x + a, y + b - 0.018, 0.312), (x + c, y + d - 0.018, 0.312), (x + c, y + d + 0.018, 0.312), (x + a, y + b + 0.018, 0.312)],
                        DARK,
                        (0, 0, 1),
                    )
        if on:
            flat('mouth', 'x', [(a, b, 0.310) for a, b in ngon(0, MID - 0.27, 0.13, 10, 0, 1.25)], '#7A2436', (0, 0, 1))
            flat('tongue', 'x', [(a, b, 0.314) for a, b in ngon(0, MID - 0.345, 0.075, 8, 0, 0.75)], '#F58A8F', (0, 0, 1))
        else:
            flat('mouth', 'x', [(a, b, 0.312) for a, b in rect(0, MID - 0.26, 0.13, 0.035)], DARK, (0, 0, 1))

    return f


def ring():
    """the noise it makes: three short strokes on each side"""
    for s in (-1, 1):
        for a in (-0.35, 0, 0.35):
            for z in (-1, 1):
                flat(
                    'stroke',
                    'x',
                    [(s * (0.86 + abs(a) * 0.0), -0.028, 0), (s * 1.12, -0.045, 0), (s * 1.12, 0.045, 0), (s * 0.86, 0.028, 0)],
                    YEL if a else WHITE,
                    (0, 0, z),
                    T(0, MID + 0.72, 0.0) @ Matrix.Rotation(s * (a + 0.42), 4, 'Z'),
                )


def build():
    node('Clock', (0, 0, 0), body)
    p = {'parent': 'Clock'}
    node('BellL', (-0.44, MID + 0.60, -0.02), bell(-1), **p)
    node('BellR', (0.44, MID + 0.60, -0.02), bell(1), **p)
    node('Hammer', (0, MID + 0.62, -0.02), hammer, **p)
    node('HandH', (0, 0, 0), hand(0.33, 0.045, DARK, 0.318), shade=0, **p)
    node('HandM', (0, 0, 0), hand(0.50, 0.032, DARK, 0.324), shade=0, **p)
    node('Pin', (0, 0, 0), pin, shade=0, **p)
    node('Asleep', (0, 0, 0), eyes(False), shade=0, **p)
    node('Awake', (0, 0, 0), eyes(True), shade=0, **p)
    node('Ring', (0, 0, 0), ring, glow=True, **p)
