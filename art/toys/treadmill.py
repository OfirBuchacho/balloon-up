"""A treadmill that switches itself on. Zero is the floor under its middle; whoever runs on it looks towards z."""

from kit import *
from build_toy import node

DARK, STEEL, STEEL2 = '#2E3550', '#9AA6BC', '#C9D2E0'
BELT = 0.67  # the top of the belt


def body():
    # deck, side rails, feet
    box('deck', 'x', 0, 0.12, 0, 2.30, 0.40, 5.42, DARK, 0.06)
    for s in (-1, 1):
        box('rail', 'x', s * 1.12, 0.10, -0.55, 0.20, 0.60, 4.30, SOFA, 0.05)
        box('stripe', 'x', s * 1.225, 0.30, -0.55, 0.02, 0.10, 4.0, CREAM, 0.004)
        for z in (-2.35, 2.25):
            box('foot', 'x', s * 0.95, 0, z, 0.34, 0.14, 0.40, NAVY, 0.03)
    # the bed under the belt and a roller at the end
    box('bed', 'x', 0, 0.40, -1.12, 1.96, 0.255, 3.36, '#1E2338', 0.05)
    lathe('roller', 'x', -1.0, 0.50, -2.70, [(0.14, 0), (0.14, 2.0)], STEEL, 8, axis='x')
    # the motor under its hood
    V = [(-1.18, 0.10, 0.56), (1.18, 0.10, 0.56), (1.18, 0.62, 0.56), (-1.18, 0.62, 0.56)]
    V += [(-1.18, 0.10, 2.74), (1.18, 0.10, 2.74), (1.18, 0.42, 2.74), (-1.18, 0.42, 2.74), (-1.18, 0.64, 1.05), (1.18, 0.64, 1.05)]
    V += [(-1.18, 0.61, 2.20), (1.18, 0.61, 2.20)]
    F = [[0, 1, 2, 3], [4, 5, 6, 7], [3, 2, 9, 8], [8, 9, 11, 10], [10, 11, 6, 7], [0, 1, 5, 4], [0, 3, 8, 10, 7, 4], [1, 2, 9, 11, 6, 5]]
    Part('hood', 'x', V, orient(V, F, Vector((0, 0.4, 1.6))), SOFA)
    for i in range(3):
        box('vent', 'x', 0, 0.58, 1.72 + 0.14 * i, 0.9, 0.07, 0.07, SOFAD, 0.01)
    # posts, handles, console
    for s in (-1, 1):
        box('post', 'x', s * 0.98, 0.55, 1.42, 0.17, 2.05, 0.26, STEEL, 0.04)
        box('arm', 'x', s * 0.98, 1.82, 0.72, 0.15, 0.15, 1.30, STEEL2, 0.04)
        lathe('grip', 'x', s * 0.98, 1.895, 0.02, [(0.10, 0), (0.12, 0.05), (0.12, 0.42), (0.10, 0.47)], RED, 8, axis='z')
    box('bar', 'x', 0, 1.80, 1.36, 1.90, 0.15, 0.17, STEEL2, 0.04)
    box('console', 'x', 0, 2.42, 1.42, 2.20, 0.95, 0.40, DARK, 0.08)
    box('frame', 'x', 0, 2.50, 1.21, 1.92, 0.78, 0.06, STEEL2, 0.02)
    lathe('cup', 'x', 0.74, 3.36, 1.42, [(0.13, 0), (0.17, 0.30), (0.17, 0.33)], RED, 8, caps=(True, False))
    lathe('cupin', 'x', 0.74, 3.64, 1.42, [(0.15, 0), (0, 0.01)], '#7A2436', 8, caps=(False, False))
    for i, c in enumerate((GREEN, YEL, RED)):
        lathe(
            'button',
            'x',
            -0.36 + i * 0.36,
            1.875,
            0,
            [(0.075, 0), (0.075, 0.05), (0, 0.07)],
            c,
            7,
            M=T(0, 0, 1.28, yaw=pi),
            axis='z',
            caps=(False, False),
        )


def belt():
    box('belt', 'x', 0, BELT - 0.03, -1.12, 1.90, 0.03, 3.30, '#39405E', 0.004)


def strip():
    """an arrow on the belt; the game runs six of them backwards"""
    for s in (-1, 1):
        V = [(0, 0, 0.10), (s * 0.62, 0, 0.34), (s * 0.62, 0, 0.20), (0, 0, -0.04)]
        flat('arrow', 'x', [(x, 0.006, z) for x, _, z in V], YEL, (0, 1, 0))


def screen(on):
    def f():
        q = lambda pts, col, d: flat('screen', 'x', [(-x, y + 2.89, 1.178 - d) for x, y in pts], col, (0, 0, -1))
        q(rect(0, 0, 1.78, 0.64), '#153B52' if on else '#1C2036', 0)
        if on:
            q([(-0.80, -0.22), (0.80, -0.22), (0.80, -0.19), (-0.80, -0.19)], '#2FA6A0', 0.004)
            for i, h in enumerate((0.10, 0.17, 0.25, 0.32, 0.40, 0.33, 0.44)):
                q(rect(0.02 + i * 0.125, -0.19 + h / 2, 0.085, h), (GREEN, GREEN, GREEN, YEL, YEL, YEL, ORG)[i], 0.004)

    return f


HEART = (0.52, 2.93, 1.165)


def heart():
    pts = [(0, -0.20), (0.21, 0.02), (0.20, 0.13), (0.11, 0.17), (0, 0.09), (-0.11, 0.17), (-0.20, 0.13), (-0.21, 0.02)]
    for i in range(8):
        a, b = pts[i], pts[(i + 1) % 8]
        flat('heart', 'x', [(0, 0, 0), (a[0], a[1], 0), (b[0], b[1], 0)], '#FF6B6B', (0, 0, -1), T(*HEART))


def lights():
    """a line along both sides, lit while it runs"""
    for s in (-1, 1):
        flat('led', 'x', [(s * 1.238, y, z) for y, z in ((0.32, -2.5), (0.32, 1.4), (0.38, 1.4), (0.38, -2.5))], '#7CFFB0', (s, 0, 0))


def build():
    node('Body', (0, 0, 0), body)
    node('Belt', (0, 0, 0), belt, shade=0.2)
    node('Arrow', (0, 0, 0), strip, shade=0)
    node('Off', (0, 0, 0), screen(False), glow=True)
    node('On', (0, 0, 0), screen(True), glow=True)
    node('Heart', HEART, heart, glow=True)
    node('Lights', (0, 0, 0), lights, glow=True)
