"""An office copier that spits paper. Zero is the floor under its middle, the paper comes out towards z."""

from kit import *
from build_toy import node

SHELL, SHELL2, DARK = '#F4EBDD', '#D9CDBB', '#38415F'
PANEL = (0.62, 1.89, 0.99)


def body():
    box('foot', 'x', 0, 0, 0, 2.06, 0.12, 2.44, DARK, 0.03)
    box('case', 'x', 0, 0.10, 0, 2.20, 1.14, 2.58, SHELL, 0.07)
    for i, y in enumerate((0.18, 0.70)):  # two paper drawers
        box('drawer', 'x', 0, y, 1.27, 1.96, 0.46, 0.08, SHELL2, 0.03)
        box('handle', 'x', 0, y + 0.27, 1.32, 0.62, 0.09, 0.07, DARK, 0.02)
        box('mark', 'x', -0.80, y + 0.10, 1.31, 0.14, 0.10, 0.02, (SOFA, YEL)[i], 0.005)
    # the upper part leaves a dark mouth between itself and the case
    box('back', 'x', 0, 1.20, -0.28, 2.20, 0.70, 2.02, SHELL, 0.06)
    for s in (-1, 1):
        box('cheek', 'x', s * 0.99, 1.20, 0.98, 0.22, 0.70, 0.62, SHELL, 0.05)
    box('brow', 'x', 0, 1.64, 0.98, 2.00, 0.26, 0.62, SHELL, 0.05)
    flat('mouth', 'x', [(-0.88, 1.24, 0.75), (0.88, 1.24, 0.75), (0.88, 1.66, 0.75), (-0.88, 1.66, 0.75)], '#1C2036', (0, 0, 1))
    box('tray', 'x', 0, 1.215, 1.10, 1.70, 0.06, 0.92, DARK, 0.02, pitch=0.10)
    # a stack of paper on the side, the panel with its buttons
    box('panel', 'x', *PANEL, 0.90, 0.15, 0.46, DARK, 0.04, pitch=0.30)
    for i in range(3):
        for j in range(2):
            box(
                'key',
                'x',
                0.08 + 0.13 * i,
                0.135,
                -0.08 + 0.15 * j,
                0.09,
                0.05,
                0.09,
                (GREEN, YEL, RED)[i] if j == 0 else SHELL,
                0.015,
                M=T(*PANEL, pitch=0.30),
            )


def lid():
    """opens at the back; the feeder on top holds a few pages"""
    box('lid', 'x', 0, 1.90, -0.20, 1.96, 0.14, 1.96, SOFA, 0.045)
    box('feeder', 'x', -0.38, 2.04, -0.24, 1.02, 0.17, 1.40, SOFAD, 0.05)
    box('sheets', 'x', -0.38, 2.20, -0.36, 0.72, 0.045, 1.02, WHITE, 0.01)
    flat('glass', 'x', [(-0.86, 1.897, -1.08), (0.86, 1.897, -1.08), (0.86, 1.897, 0.68), (-0.86, 1.897, 0.68)], WHITE, (0, -1, 0))


def scan():
    """the bar of light that runs under the lid"""
    box('scan', 'x', 0, 1.885, 0, 1.70, 0.03, 0.16, '#B8FFD8', 0)


def eyes(on):
    """two lamps over the mouth: green while it waits, red and cross when it works"""

    def f():
        for s in (-1, 1):
            c = '#FF5A4A' if on else '#7CFFB0'
            flat('lamp', 'x', [(x, y, 1.302) for x, y in ngon(s * 0.46, 1.765, 0.085, 9)], c, (0, 0, 1))
            if on:
                a = s * 0.45
                flat(
                    'brow',
                    'x',
                    [
                        (s * 0.46 + x * math.cos(a) - y * math.sin(a), 1.850 + x * math.sin(a) + y * math.cos(a), 1.306)
                        for x, y in rect(0, 0, 0.30, 0.055)
                    ],
                    '#38415F',
                    (0, 0, 1),
                )

    return f


def rings():
    for s in (-1, 1):
        lathe('ring', 'x', s * 0.46, 1.765, 1.285, [(0.125, 0), (0.125, 0.012)], DARK, 10, axis='z')


def display(on):
    def f():
        M = T(*PANEL, pitch=0.30) @ T(-0.22, 0.155, 0)
        flat('lcd', 'x', [(-0.15, 0, 0.19), (0.15, 0, 0.19), (0.15, 0, -0.17), (-0.15, 0, -0.17)], '#8BE8FF' if on else '#2B4A5E', (0, 1, 0), M)
        if on:
            for i in range(3):
                flat(
                    'line',
                    'x',
                    [
                        (-0.11, 0.004, 0.13 - i * 0.11),
                        (0.11 - 0.05 * i, 0.004, 0.13 - i * 0.11),
                        (0.11 - 0.05 * i, 0.004, 0.08 - i * 0.11),
                        (-0.11, 0.004, 0.08 - i * 0.11),
                    ],
                    '#153B52',
                    (0, 1, 0),
                    M,
                )

    return f


def page():
    """one sheet, bent a little, printed on both sides"""
    w, h, n = 0.40, 0.54, 3
    V = []
    for i in range(n + 1):
        z = -h + 2 * h * i / n
        y = 0.075 * math.cos(z / h * 1.5)
        V += [(-w, y, z), (w, y, z)]
    F = [[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(n)]
    up = [f if (Vector(V[f[1]]) - Vector(V[f[0]])).cross(Vector(V[f[2]]) - Vector(V[f[0]])).y > 0 else f[::-1] for f in F]
    Part('page', 'x', V, up + [f[::-1] for f in up], WHITE)
    for d in (0.008, -0.008):
        for i, (z, l, c) in enumerate(
            ((-0.36, 0.22, RED), (-0.20, 0.30, NAVY), (-0.08, 0.30, NAVY), (0.04, 0.24, NAVY), (0.16, 0.30, NAVY), (0.32, 0.12, SOFA))
        ):
            y = 0.075 * math.cos(z / h * 1.5) - 0.006 + d + (0.004 if d > 0 else 0)
            flat(
                'text',
                'x',
                [(-0.31, y, z - 0.028), (-0.31 + 2 * l, y, z - 0.028), (-0.31 + 2 * l, y, z + 0.028), (-0.31, y, z + 0.028)],
                c,
                (0, d, 0),
            )


def build():
    node('Body', (0, 0, 0), body)
    node('Lid', (0, 1.92, -1.16), lid)
    node('Scan', (0, 0, 0), scan, glow=True)
    node('Rings', (0, 0, 0), rings, shade=0)
    node('Calm', (0, 0, 0), eyes(False), glow=True)
    node('Cross', (0, 0, 0), eyes(True), glow=True)
    node('Off', (0, 0, 0), display(False), glow=True)
    node('On', (0, 0, 0), display(True), glow=True)
    node('Page', (0, 0, 0), page, shade=0)
