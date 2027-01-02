#!/usr/bin/env python3
"""Draws VOTR's city: one building per map stop, the street map, and the scenes.

Everything is original, drawn here in code. Run from web/:
    python3 scripts/build-city-art.py
Writes SVG files to src/assets/city/. Needs only the standard library.

Colors carry no party meaning: no stop is red or blue.
"""
import math
import random
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'src' / 'assets' / 'city'
INK = '#1e2a36'
CORAL, GOLD, TEAL, PLUM, GREEN, STONE, GLASS = '#e07a5f', '#e8a33d', '#2a9d8f', '#7c6bb0', '#5ba46b', '#f3ede2', '#fff4d6'
PALE = '#e3e9eb'


def n(v):
    return f'{v:.1f}'.rstrip('0').rstrip('.').replace('-0', '0', 1) if abs(v) < 0.05 else f'{v:.1f}'.rstrip('0').rstrip('.')


def pr(x, y, z=0):
    """World to screen. Each step east or south moves down the page."""
    return (x - y) * .866, (x + y) * .5 - z


def mix(a, b, k):
    p = [int(a[i:i + 2], 16) for i in (1, 3, 5)]
    q = [int(b[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f'{round(u + (v - u) * k):02x}' for u, v in zip(p, q))


def poly(pts, fill):
    return '<path fill="%s" d="M%sz"/>' % (fill, 'L'.join(f'{n(a)} {n(b)}' for a, b in pts))


def line(pts, color, w, extra=''):
    return '<path fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round" %s d="M%s"/>' % (
        color, w, extra, 'L'.join(f'{n(a)} {n(b)}' for a, b in pts))


def light(c): return mix(c, '#ffffff', .35)
def shade(c): return mix(c, INK, .2)
def flat(x, y, w, d, c, z=0): return poly([pr(x, y, z), pr(x + w, y, z), pr(x + w, y + d, z), pr(x, y + d, z)], c)


def box(x, y, w, d, h, c, z=0, win=None):
    s = poly([pr(x, y + d, z), pr(x + w, y + d, z), pr(x + w, y + d, z + h), pr(x, y + d, z + h)], c)
    s += poly([pr(x + w, y, z), pr(x + w, y + d, z), pr(x + w, y + d, z + h), pr(x + w, y, z + h)], shade(c))
    s += flat(x, y, w, d, light(c), z + h)
    if win:
        for zz in range(7, int(h) - 6, 12):
            for side, size in ((0, w), (1, d)):
                k = max(2, int(size // 13))
                for i in range(k):
                    a = 4 + i * (size - 8) / k
                    b = a + (size - 8) / k - 4
                    at = (lambda q, zq: pr(x + q, y + d, zq)) if side == 0 else (lambda q, zq: pr(x + w, y + q, zq))
                    s += poly([at(a, z + zz), at(b, z + zz), at(b, z + zz + 7), at(a, z + zz + 7)], mix(win, INK, .15 * side))
    return s


def hip(x, y, w, d, h, c, z=0):
    """A roof that rises to a point."""
    top = pr(x + w / 2, y + d / 2, z + h)
    return poly([pr(x, y + d, z), pr(x + w, y + d, z), top], c) + poly([pr(x + w, y, z), pr(x + w, y + d, z), top], shade(c))


def gable(x, y, w, d, h, roof, wall, z=0):
    """A ridge running east to west, with the gable end on the right."""
    a, b = pr(x, y + d / 2, z + h), pr(x + w, y + d / 2, z + h)
    return poly([pr(x + w, y, z), pr(x + w, y + d, z), b], shade(wall)) + poly([pr(x, y + d, z), pr(x + w, y + d, z), b, a], roof) + poly([pr(x, y, z), pr(x + w, y, z), b, a], light(roof))


def columns(x, y, w, d, h, c, z=0, k=5):
    s = ''
    for i in range(k):
        q = 2 + i * (w - 7) / (k - 1)
        s += poly([pr(x + q, y + d, z), pr(x + q + 3.5, y + d, z), pr(x + q + 3.5, y + d, z + h), pr(x + q, y + d, z + h)], c)
        q = 2 + i * (d - 7) / (k - 1)
        s += poly([pr(x + w, y + q, z), pr(x + w, y + q + 3.5, z), pr(x + w, y + q + 3.5, z + h), pr(x + w, y + q, z + h)], mix(c, INK, .12))
    return s


def dome(x, y, r, c, z=0, drum=8):
    a, b = pr(x, y, z)
    w = r * 1.22
    s = f'<path fill="{STONE}" d="M{n(a-w)} {n(b-drum)}v{drum}a{n(w)} {n(w*.58)} 0 0 0 {n(2*w)} 0v{-drum}z"/>'
    s += f'<path fill="{c}" d="M{n(a-w)} {n(b-drum)}a{n(w)} {n(w*1.15)} 0 0 1 {n(2*w)} 0a{n(w)} {n(w*.58)} 0 0 1 {n(-2*w)} 0z"/>'
    s += f'<path fill="{shade(c)}" d="M{n(a+w*.25)} {n(b-drum-w*1.1)}a{n(w)} {n(w*1.15)} 0 0 1 {n(w*.75)} {n(w*1.1)}a{n(w)} {n(w*.58)} 0 0 1 {n(-w*.75)} {n(w*.55)}q{n(w*.35)} {n(-w*.9)} 0 {n(-w*1.65)}z"/>'
    return s + line([(a, b - drum - w * 1.15), (a, b - drum - w * 1.15 - 9)], STONE, 3)


def flag(x, y, z, h=24, c=GOLD):
    a, b = pr(x, y, z)
    return line([(a, b), (a, b - h)], INK, 2) + f'<path fill="{c}" d="M{n(a)} {n(b-h)}h17l-4.500 5 4.500 5h-17z"/>'.replace('4.500', '4.5')


def tree(x, y, k=1.0, c='#6fb39a'):
    a, b = pr(x, y)
    return line([(a, b), (a, b - 8 * k)], '#8a7a66', 2) + f'<ellipse cx="{n(a)}" cy="{n(b-15*k)}" rx="{n(7.5*k)}" ry="{n(9.5*k)}" fill="{c}"/>'


def star(cx, cy, r, k=.45):
    return 'M' + 'L'.join(f'{n(cx+(r if i%2==0 else r*k)*math.sin(i*math.pi/5))} {n(cy-(r if i%2==0 else r*k)*math.cos(i*math.pi/5))}' for i in range(10)) + 'z'


ICON = {
    'star': f'<path fill="#fff" d="{star(0,0,10.5)}"/>',
    'paper': '<path fill="#fff" d="M-6-8h8l4 4V8H-6z"/><path stroke="%s" stroke-width="1.8" d="M-3-1h6M-3 3.500h6"/>'.replace('3.500', '3.5') % INK,
    'case': '<path fill="#fff" d="M-9-4H9V7H-9z"/><path fill="none" stroke="#fff" stroke-width="2" d="M-4-4v-4h8v4"/><path stroke="%s" stroke-width="1.6" d="M-9 1H9"/>' % INK,
    'lens': '<circle cx="-2" cy="-2" r="5.5" fill="none" stroke="#fff" stroke-width="2.6"/><path stroke="#fff" stroke-width="3" stroke-linecap="round" d="M2.500 2.500 7 7"/>'.replace('2.500', '2.5'),
    'check': '<path fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" d="M-6 .5l4 4.500 8-9"/>'.replace('4.500', '4.5'),
    'ask': '<path fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" d="M-4-4a4 4 0 1 1 5.500 3.700Q0 1 0 3"/><circle cy="7.5" r="1.9" fill="#fff"/>'.replace('5.500 3.700', '5.5 3.7'),
}


def sign(x, y, z, c, icon):
    a, b = pr(x, y, z)
    return line([(a, b), (a, b - 10)], INK, 2.4) + f'<circle cx="{n(a)}" cy="{n(b-22)}" r="15" fill="{c}"/><g transform="translate({n(a)} {n(b-22)})">{ICON[icon]}</g>'


def car(x, y, c=GOLD, along='x'):
    s = box(x, y, 22, 11, 6, c, 2) + box(x + 5, y + 1.5, 11, 8, 5, GLASS, 8) if along == 'x' else box(x, y, 11, 22, 6, c, 2) + box(x + 1.5, y + 5, 8, 11, 5, GLASS, 8)
    return s


# --- The guide: a paper ballot who knows the city ----------------------------
def paper(mood='smile'):
    """The sheet and its face. The feet are at y 0, so the sheet starts at -14."""
    s = '<path fill="#b9c5cb" d="M19-72l6 4v49q0 5-5 5h-34l-5-4z"/>'
    s += '<path fill="#fff" stroke="#1e2a36" stroke-width="1.6" stroke-linejoin="round" d="M-17-74h26l12 12v41q0 5-5 5h-33q-5 0-5-5v-48q0-5 5-5z"/>'
    s += f'<path fill="{GOLD}" stroke="#1e2a36" stroke-width="1.6" stroke-linejoin="round" d="M9-74v8q0 4 4 4h8z"/>'
    s += f'<path fill="none" stroke="{TEAL}" stroke-width="3.4" stroke-linecap="round" d="M-15-67H0"/>'
    eye = '<ellipse cx="{}" cy="-52" rx="2.7" ry="3.5" fill="#1e2a36"/><circle cx="{}" cy="-53.4" r="1" fill="#fff"/>'
    s += eye.format(-8, -7.1) + eye.format(8, 8.9)
    s += f'<g fill="{CORAL}" opacity=".45"><ellipse cx="-14" cy="-45.500" rx="3" ry="2"/><ellipse cx="14" cy="-45.500" rx="3" ry="2"/></g>'.replace('.500', '.5')
    if mood == 'smile':
        s += '<path fill="none" stroke="#1e2a36" stroke-width="2" stroke-linecap="round" d="M-5-46q5 5 10 0"/>'
    else:
        s += f'<path fill="{INK}" d="M-6-47.500h12q-1 8-6 8t-6-8z"/><path fill="{CORAL}" d="M-3-41.500q3-2.500 6 0-1.500 2-3 2t-3-2z"/>'.replace('.500', '.5')
    for y, full in ((-34, True), (-25, False)):
        s += f'<rect x="-16" y="{y-2.5}" width="9" height="5" rx="2.5" fill="{TEAL if full else "#fff"}" stroke="{TEAL if full else "#73808c"}" stroke-width="1.3"/>'
        s += f'<path stroke="#aab6be" stroke-width="2.4" stroke-linecap="round" d="M-2 {y}h{16 if full else 12}"/>'
    return s


def limb(d): return f'<path fill="none" stroke="{INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" d="{d}"/>'
def hand(x, y): return f'<circle cx="{x}" cy="{y}" r="4.2" fill="#fff" stroke="{INK}" stroke-width="1.6"/>'
def shoe(x, y, side): return f'<path fill="{CORAL}" stroke="{INK}" stroke-width="1.4" stroke-linejoin="round" d="M{x-4*side} {y-5}h{5*side}q{7*side} 1 {8*side} 6h{-13*side}z"/>'


def guide(pose):
    if pose == 'wave':
        return limb('M-8-15V-4M8-15V-4') + shoe(-8, 0, -1) + shoe(8, 0, 1) + limb('M21-40q9-3 11-17') + paper() + limb('M-22-38q-10 4-5 14') + hand(-26, -23) + hand(33, -60)
    if pose == 'walk':
        bag = f'<path fill="none" stroke="{INK}" stroke-width="1.8" d="M-32-29q5-10 10 0"/><path fill="{CORAL}" stroke="{INK}" stroke-width="1.6" stroke-linejoin="round" d="M-35-29h16l1 17h-18z"/><path fill="#fff" d="{star(-27, -20.5, 5)}"/>'
        return limb('M-7-15l-6 9M7-15l6 10') + shoe(-15, -4, 1) + shoe(13, 0, 1) + limb('M21-40q8 5 11 13') + paper() + limb('M-20-40q-6 3-7 9') + bag + hand(-27, -31) + hand(33, -25)
    return limb('M-8-15l-7 8M8-15l7 6') + shoe(-15, -4, -1) + shoe(15, -5, 1) + limb('M21-42q9-7 9-22') + limb('M-22-42q-9-7-9-22') + paper('open') + hand(-31, -67) + hand(30, -67)


# --- Neighbors: about 36 tall, feet at 0. Everyone, and no party colors. -----
def head(x, y, skin, hair, style='short'):
    back = {'bun': f'<circle cx="{x}" cy="{y-6.5}" r="2.6" fill="{hair}"/>', 'afro': f'<circle cx="{x}" cy="{y-1.6}" r="6.6" fill="{hair}"/>',
            'long': f'<path fill="{hair}" d="M{x-5} {y-1}a5 5 0 0 1 10 0v8h-10z"/>', 'scarf': f'<path fill="{hair}" d="M{x-5.4} {y}a5.4 5.6 0 0 1 10.8 0l1 8h-12.800z"/>'.replace('.800', '.8')}.get(style, '')
    s = back + f'<circle cx="{x}" cy="{y}" r="4.3" fill="{skin}"/>'
    if style == 'scarf':
        return s + f'<path fill="none" stroke="{hair}" stroke-width="2" d="M{x-4} {y+2}a4.400 4.400 0 1 1 8 0"/>'.replace('.400', '.4')
    return s + f'<path fill="{hair}" d="M{x-4.4} {y}a4.4 4.4 0 0 1 8.8 0q-4-2.500-8.800 0z"/>'.replace('.500', '.5').replace('.800', '.8')


def body(x, top, c, legs=INK, h=12, w=10):
    """Legs, then a rounded top that starts at the shoulders."""
    return f'<path stroke="{legs}" stroke-width="3.2" stroke-linecap="round" d="M{x-2.2} {top+h-1}V-1.500M{x+2.2} {top+h-1}V-1.500"/><rect x="{x-w/2}" y="{top}" width="{w}" height="{h}" rx="4" fill="{c}"/>'.replace('.500', '.5')


def arm(d, c): return f'<path fill="none" stroke="{c}" stroke-width="2.6" stroke-linecap="round" d="{d}"/>'


DEEP, BROWN, TAN, FAIR = '#6b4430', '#a06a45', '#cf9a6b', '#f0c9a4'
PEOPLE = [
    lambda: body(0, -25, CORAL) + arm('M4-22q5-3 5-10', BROWN) + head(0, -30, BROWN, '#2b2320', 'bun'),
    lambda: body(0, -26, GOLD, '#5b6875', 13) + arm('M-4-22l-3 8M4-22l3 8', FAIR) + head(0, -31, FAIR, '#8a4b2a'),
    lambda: body(0, -25, TEAL, '#46535f', 16, 11) + head(0, -29.5, TAN, PLUM, 'scarf'),
    lambda: '<circle cx="-2" cy="-7" r="6.5" fill="none" stroke="#1e2a36" stroke-width="2"/><circle cx="7" cy="-2.500" r="2" fill="#1e2a36"/>'.replace('.500', '.5') + arm('M-1-10h7l3 8', '#46535f') + f'<rect x="-6" y="-22" width="9.500" height="13" rx="4" fill="{PLUM}"/>'.replace('.500', '.5') + arm('M1-18l5 5', DEEP) + head(-1, -26.5, DEEP, '#1c1613'),
    lambda: body(0, -24, GREEN, '#73808c') + arm('M4-20l5 5', FAIR) + '<path stroke="#8a7a66" stroke-width="1.8" stroke-linecap="round" d="M9-15V-1"/>' + head(0, -29, FAIR, '#dfe3e6'),
    lambda: body(-5, -26, TEAL, h=13) + head(-5, -31, TAN, '#3a2a20', 'long') + f'<g transform="translate(7 0)">{body(0, -15, GOLD, h=8, w=8)}{head(0, -19, TAN, "#3a2a20")}</g>' + arm('M-1-22l5 9', TAN),
    lambda: f'<rect x="-8" y="-24" width="6" height="10" rx="2.500" fill="{GOLD}"/>'.replace('.500', '.5') + body(0, -25, PLUM, '#46535f') + arm('M4-22q5-3 5-9', DEEP) + head(0, -30.5, DEEP, '#1c1613', 'afro'),
    lambda: body(-5, -26, STONE, TEAL, 13) + arm('M-1-22l6 9', FAIR) + head(-5, -31, FAIR, '#c98b3f', 'long') + '<path fill="#b07a4a" d="M4-8h7l2-4 3 1-1 4v7h-2v-4H7v4H5z"/>',
]


def person(i, x=0, y=0, k=1.0): return f'<g transform="translate({n(x)} {n(y)}) scale({k})"><ellipse cy="-.5" rx="9" ry="3" fill="{INK}" opacity=".16"/>{PEOPLE[i % len(PEOPLE)]()}</g>'


# --- One building per stop, on a footprint from -31 to 31 -------------------
def city_bonds(): return box(-35, -35, 30, 30, 70, GOLD, 0, GLASS) + box(-1, -33, 32, 30, 112, TEAL, 0, GLASS) + box(-31, -1, 30, 32, 86, CORAL, 0, GLASS) + box(5, 5, 26, 26, 48, GOLD, 0, GLASS)
def commission(): return box(-31, -31, 62, 62, 8, STONE) + box(-26, -26, 52, 52, 38, CORAL, 8, GLASS) + box(-31, -31, 62, 62, 5, STONE, 46) + box(-12, -12, 24, 24, 18, CORAL, 51) + flag(0, 0, 69)
def commission_district(): return box(-31, -31, 62, 28, 62, PLUM, 0, GLASS) + box(-31, -1, 62, 32, 34, GOLD, 0, GLASS) + flag(0, -17, 62)
def sheriff(): return box(-31, -31, 62, 62, 44, TEAL, 0, GLASS) + box(-11, -11, 22, 22, 10, STONE, 44) + sign(0, 0, 54, GOLD, 'star')
def soil_water(): return flat(-35, -35, 70, 70, '#bfe0c2') + poly([pr(-35, 10), pr(35, -2), pr(35, 16), pr(-35, 28)], '#8ccbd3') + box(-28, -31, 40, 24, 26, GREEN, 0, GLASS) + tree(26, -24, 1.3, '#3f8b5a') + tree(-20, 33, 1.1, '#3f8b5a') + tree(25, 27, 1.2)
def clerk(): return box(-31, -31, 62, 62, 20, GOLD, 0, GLASS) + box(-26, -26, 52, 52, 20, STONE, 20, GOLD) + box(-21, -21, 42, 42, 20, GOLD, 40, GLASS) + sign(0, 0, 60, PLUM, 'paper')
def district_attorney(): return box(-31, -31, 62, 62, 28, STONE, 0, PLUM) + box(-24, -24, 48, 48, 40, PLUM, 28, GLASS) + sign(0, 0, 68, GOLD, 'case')
def district_court(): return box(-31, -31, 62, 44, 8, STONE) + box(-28, -28, 56, 38, 24, GREEN, 8) + columns(-28, -28, 56, 38, 24, STONE, 8, 6) + box(-31, -31, 62, 44, 5, STONE, 32) + hip(-31, -31, 62, 44, 20, GREEN, 37) + car(-24, 20, GOLD) + car(8, 20, CORAL)
def superior_court(): return box(-31, -31, 62, 62, 8, STONE) + box(-27, -27, 54, 54, 32, CORAL, 8) + columns(-27, -27, 54, 54, 32, STONE, 8, 6) + box(-31, -31, 62, 62, 5, STONE, 40) + gable(-31, -31, 62, 62, 24, CORAL, STONE, 45)
def appeals_court(): return box(-31, -31, 62, 62, 8, STONE) + box(-27, -27, 54, 54, 46, PLUM, 8, GLASS) + box(-31, -31, 62, 62, 5, STONE, 54) + sign(0, 0, 59, TEAL, 'lens')
def supreme_court(): return box(-35, -35, 70, 70, 5, STONE) + box(-31, -31, 62, 62, 5, STONE, 5) + box(-26, -26, 52, 52, 44, GOLD, 10) + columns(-26, -26, 52, 52, 44, STONE, 10, 5) + box(-31, -31, 62, 62, 6, STONE, 54) + gable(-31, -31, 62, 62, 26, GOLD, STONE, 60)
def nc_house(): return box(-31, -31, 62, 62, 34, STONE, 0, TEAL) + box(-33, -33, 66, 66, 4, TEAL, 34) + hip(-24, -24, 48, 48, 40, TEAL, 38)
def nc_senate(): return box(-31, -31, 62, 62, 34, STONE, 0, PLUM) + box(-33, -33, 66, 66, 4, PLUM, 34) + hip(-28, -28, 27, 27, 28, PLUM, 38) + hip(1, -28, 27, 27, 28, PLUM, 38) + hip(-28, 1, 27, 27, 28, PLUM, 38) + hip(1, 1, 27, 27, 28, PLUM, 38)
def state_questions(): return box(-31, -31, 62, 62, 10, STONE) + box(-24, -24, 22, 48, 54, GREEN, 10, GLASS) + box(2, -24, 22, 48, 54, GOLD, 10, GLASS) + sign(0, 0, 64, INK, 'ask')
def us_house(): return box(-35, -31, 70, 62, 7, STONE) + box(-31, -27, 62, 54, 28, STONE, 7, CORAL) + box(-16, -16, 32, 32, 10, STONE, 35) + dome(0, 0, 17, CORAL, 47, 12)
def us_senate(): return box(-35, -31, 70, 62, 7, STONE) + box(-31, -27, 62, 54, 28, STONE, 7, TEAL) + box(-16, -16, 32, 32, 10, STONE, 35) + dome(0, 0, 17, TEAL, 47, 12) + flag(-25, 20, 35, 30) + flag(25, -20, 35, 30)
def front_door():
    """The voter's own home: where the road starts."""
    s = flat(-33, -33, 66, 66, '#cfe6cd') + box(-27, -25, 50, 42, 26, STONE, 0, CORAL)
    s += poly([pr(-6, 17, 0), pr(6, 17, 0), pr(6, 17, 20), pr(-6, 17, 20)], TEAL) + poly([pr(-7, 17, 0), pr(7, 17, 0), pr(7, 33, 0), pr(-7, 33, 0)], '#e9eef0')
    return s + gable(-30, -28, 56, 48, 26, CORAL, STONE, 26) + tree(-26, 27, .9) + tree(28, 24, 1.1)
def polls(): return box(-35, -35, 70, 70, 6, STONE) + box(-30, -30, 60, 60, 34, GOLD, 6, GLASS) + gable(-34, -34, 68, 68, 30, TEAL, GOLD, 40) + sign(28, 30, 8, TEAL, 'check')


STOPS = {
    'city-bonds': city_bonds, 'commission': commission, 'commission-district': commission_district, 'sheriff': sheriff,
    'soil-water': soil_water, 'clerk': clerk, 'district-attorney': district_attorney, 'district-court': district_court,
    'superior-court': superior_court, 'appeals-court': appeals_court, 'supreme-court': supreme_court, 'nc-house': nc_house,
    'nc-senate': nc_senate, 'state-questions': state_questions, 'us-house': us_house, 'us-senate': us_senate, 'polls': polls, 'front-door': front_door,
}


def svg(x, y, w, h, body, scale=1):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {w} {h}" width="{round(w*scale)}" height="{round(h*scale)}">{body}</svg>\n'


# --- The street map: 390 wide, and it repeats every 726 down ----------------
LEG = 242  # one block. The road turns at every corner, so a stop is 121 lower than the last.
CURB = 15
GROUND, BLOCK, LEAF = '#dde5e8', '#f4f7f7', '#a9cfc0'


def streets():
    """Three block rows drawn once. Each block depends on its place modulo three, so the tile repeats with no seam."""
    s = f'<path fill="{GROUND}" d="M0 0h390v726H0z"/>'
    cells = [(i, j) for i in range(-4, 8) for j in range(-4, 8)]
    ox, oy = 300, 0
    g = ''.join(flat(i * LEG + CURB, j * LEG + CURB, LEG - 2 * CURB, LEG - 2 * CURB, BLOCK) for i, j in cells)
    size = (LEG - 2 * CURB - 16) / 3
    for i, j in sorted(cells, key=lambda c: c[0] + c[1]):
        sx, sy = pr((i + .5) * LEG, (j + .5) * LEG)
        if not (-230 < sx + ox < 620 and -140 < sy + oy < 870):
            continue
        rnd = random.Random((i - j) * 31 + (i % 3) * 7 + 5)
        for a, b in sorted(((a, b) for a in range(3) for b in range(3)), key=sum):
            x, y = i * LEG + CURB + 8 + a * size, j * LEG + CURB + 8 + b * size
            h, park = rnd.choice([10, 14, 18, 22]), rnd.random() > .7
            if a == 2 and b == 2 and i - j in (-1, 0):
                continue  # the corner lot where a stop's building stands
            if min(a, b) == 0:
                h = min(h, 12)  # never over the street behind it
            g += tree(x + 20, y + 20, 1.1, LEAF) + tree(x + 40, y + 30, .9, LEAF) + tree(x + 24, y + 46, 1, LEAF) if park else box(x + 4, y + 4, size - 10, size - 10, h, '#e9eef0')
    return s + f'<g transform="translate({ox} {oy})">{g}</g>'


# --- Scenes: a neighborhood on a 3 by 3 grid of lots, 360 by 290 ------------
def scene(tint, lots, cell=92):
    s = f'<path fill="{tint}" d="M0 0h360v290H0z"/>'
    g = ''
    grid = [(i, j) for i in range(-3, 4) for j in range(-3, 4)]
    for i, j in grid:
        g += flat(i * cell - cell / 2 + 7, j * cell - cell / 2 + 7, cell - 14, cell - 14, mix(tint, '#ffffff', .6))
    rnd = random.Random(4)
    for i, j in sorted(grid, key=lambda c: c[0] + c[1]):
        x, y = pr(i * cell, j * cell)
        if (i, j) in lots:
            g += f'<g transform="translate({n(x)} {n(y)})">{lots[(i, j)]}</g>'
        elif i + j < 1:
            k = rnd.random()
            g += f'<g transform="translate({n(x)} {n(y)})">' + (tree(-10, 0, 1.2) + tree(14, 8) if k > .75 else box(-28, -28, 56, 56, rnd.choice([16, 24, 34, 44]), mix(tint, '#ffffff', .35))) + '</g>'
    return s + f'<g transform="translate(180 158)">{g}</g>'


def home(c, roof): return box(-22, -20, 44, 40, 22, STONE, 0, c) + gable(-25, -23, 50, 46, 22, roof, STONE, 22) + tree(28, 26, .9)


def coins(x, y, k, c=GOLD):
    s = ''
    for i in range(k):
        a, b = pr(x, y, i * 7)
        s += f'<path fill="{shade(c)}" d="M{n(a-19)} {n(b-7)}v7a19 11 0 0 0 38 0v-7z"/><ellipse cx="{n(a)}" cy="{n(b-7)}" rx="19" ry="11" fill="{light(c)}"/><ellipse cx="{n(a)}" cy="{n(b-7)}" rx="12" ry="6.5" fill="{c}"/>'
    return s


def bus(c=GOLD): return flat(-40, -11, 80, 22, INK) + box(-40, -11, 80, 22, 8, STONE, 3) + box(-40, -11, 80, 22, 22, c, 11, GLASS)
def school(): return box(-38, -32, 76, 30, 36, CORAL, 0, GLASS) + flag(26, -18, 36, 30) + box(-38, -2, 30, 34, 36, CORAL, 0, GLASS) + box(-38, -2, 30, 34, 4, STONE, 36) + tree(12, 18, 1.1)
def ballot_box(): return box(-32, -32, 64, 64, 54, TEAL) + flat(-20, -5, 40, 10, INK, 54) + poly([pr(-14, 0, 54), pr(14, 0, 54), pr(14, 0, 92), pr(-14, 0, 92)], '#ffffff') + line([pr(-6, 0, 74), pr(-1, 0, 68), pr(8, 0, 84)], GREEN, 4) + sign(33, 33, 0, GOLD, 'check')
def station(): return box(-36, -28, 72, 56, 36, CORAL, 0, GLASS) + box(-36, -28, 24, 56, 30, STONE, 36, CORAL) + hip(-36, -28, 24, 56, 16, CORAL, 66)


SCENES = {
    'housing': ('#f9e7c9', {(0, 0): home(CORAL, CORAL), (1, -1): home(GOLD, TEAL), (-1, 1): home(PLUM, PLUM), (1, 0): home(GREEN, GREEN), (0, 1): home(TEAL, GOLD), (1, 1): home(CORAL, TEAL)}),
    'taxes': ('#dcefe6', {(0, 0): coins(-26, -26, 9) + coins(26, -26, 6) + coins(-26, 26, 5) + coins(26, 26, 3), (1, -1): box(-28, -28, 56, 56, 46, PLUM, 0, GLASS), (-1, 1): box(-28, -28, 56, 56, 32, CORAL, 0, GLASS), (1, 1): tree(-14, 0) + tree(12, 8, 1.2)}),
    'schools': ('#fae3d9', {(0, 0): school(), (1, 0): bus(), (0, 1): tree(-16, -10, 1.3) + tree(16, 0, 1.1), (1, 1): tree(0, 0, 1.2), (-1, 1): home(GOLD, GREEN)}),
    'safety': ('#e4e0f1', {(0, 0): sheriff(), (1, -1): station(), (0, 1): car(-30, 6, GOLD) + car(6, 6, TEAL), (1, 1): tree(0, 0, 1.2), (-1, 1): home(GOLD, PLUM)}),
    'getting-around': ('#dcefe6', {(0, 0): box(-42, -14, 84, 28, 6, STONE) + f'<g transform="translate(0 -6)">{bus(CORAL)}</g>', (1, 0): car(-30, -6, GOLD) + car(8, -6, TEAL), (1, -1): box(-28, -28, 56, 56, 60, TEAL, 0, GLASS), (-1, 1): box(-28, -28, 56, 56, 38, PLUM, 0, GLASS), (0, 1): bus(GREEN), (1, 1): tree(0, 0, 1.2), (-1, 0): box(-28, -28, 56, 56, 72, GOLD, 0, GLASS)}),
    'courts': ('#f9e7c9', {(0, 0): f'<g transform="scale(1.1)">{supreme_court()}</g>', (1, -1): district_attorney(), (-1, 1): box(-28, -28, 56, 56, 34, TEAL, 0, GLASS), (1, 1): tree(-14, 0, 1.2) + tree(12, 6)}),
    'voting': ('#e4e0f1', {(0, 0): f'<g transform="scale(1.1)">{ballot_box()}</g>', (1, -1): polls(), (-1, 1): box(-28, -28, 56, 56, 40, CORAL, 0, GLASS), (1, 1): tree(0, 0, 1.2)}),
}


def front():
    """The front page: the road comes into town and ends at the polls."""
    s = f'<path fill="{GROUND}" d="M0 0h390v340H0z"/>'
    c = 136
    grid = [(i, j) for i in range(-4, 5) for j in range(-5, 5)]
    g = ''.join(flat(i * c + 11, j * c + 11, c - 22, c - 22, BLOCK) for i, j in grid)
    start, here, end = pr(-.5 * c, c), pr(0, c), pr(.55 * c, c)
    g += line([start, end], '#33424f', 15)
    g += line([here, end], '#ffffff', 4.5, 'stroke-dasharray=".1 11"') + line([start, here], GOLD, 4.5)
    put = {(-1, -1): sheriff(), (0, -1): us_house(), (-2, 0): city_bonds(), (-2, 1): district_court(), (0, 0): polls(),
           (-1, 1): nc_house(), (1, -1): district_attorney(), (1, 0): commission(), (-1, 0): front_door(), (0, 1): tree(-34, 22, 1.2)}
    rnd = random.Random(8)
    for i, j in sorted(grid, key=lambda q: q[0] + q[1]):
        x, y = pr((i + .5) * c, (j + .5) * c)
        k = 1.35 if (i, j) == (0, 0) else .95
        body = f'<g transform="scale({k})">{put[(i, j)]}</g>' if (i, j) in put else tree(-16, 0, 1.2) + tree(12, 12) if rnd.random() > .6 else box(-40, -40, 80, 80, rnd.choice([10, 14, 20]), PALE)
        g += f'<g transform="translate({n(x)} {n(y)})">{body}</g>'
    # The line at the polls, and neighbors on their way.
    for k, (u, v) in enumerate([(1.0, .99), (.96, 1.16), (.99, 1.34), (.9, 1.5), (1.4, .98), (1.72, .97), (-.28, 1.3), (-.62, 1.22)]):
        g += person(k, *pr(u * c, v * c), 1.15)
    a, b = pr(.36 * c, 1.36 * c)
    g += f'<ellipse cx="{n(a)}" cy="{n(b)}" rx="26" ry="9" fill="{INK}" opacity=".14"/><g transform="translate({n(a)} {n(b)})">{guide("wave")}</g>'
    return s + f'<g transform="translate(200 140)">{g}</g>'


def icon(bleed=0):
    """The app icon: the polling place on a teal field."""
    return f'<rect x="{-bleed}" y="{-bleed}" width="{512+2*bleed}" height="{512+2*bleed}" rx="{0 if bleed else 112}" fill="#0f766e"/><g transform="translate(256 318) scale(3)">{box(-35, -35, 70, 70, 6, STONE)}{box(-30, -30, 60, 60, 34, GOLD, 6, GLASS)}{gable(-34, -34, 68, 68, 30, CORAL, GOLD, 40)}</g><g transform="translate(360 372) scale(4.2)"><circle r="17" fill="#0f766e" stroke="#fff" stroke-width="3"/>{ICON["check"]}</g>'


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name, draw in STOPS.items():
        (OUT / f'{name}.svg').write_text(svg(-72, -150, 144, 196, draw(), 2))
    (OUT / 'streets.svg').write_text(svg(0, 0, 390, 726, streets()))
    (OUT / 'front.svg').write_text(svg(0, 0, 390, 340, front(), 2))
    (OUT.parent.parent.parent / 'public' / 'favicon.svg').write_text(svg(0, 0, 512, 512, icon()))
    for pose in ('walk', 'cheer'):
        (OUT / f'guide-{pose}.svg').write_text(svg(-40, -80, 80, 84, guide(pose), 3))
    for i in range(len(PEOPLE)):
        (OUT / f'neighbor-{i + 1}.svg').write_text(svg(-18, -40, 36, 44, person(i), 4))
    for name, (tint, lots) in SCENES.items():
        (OUT / f'issue-{name}.svg').write_text(svg(0, 0, 360, 290, scene(tint, lots), 2))
