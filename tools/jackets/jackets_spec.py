# Geometry of every hotspot, in pixels of the SOURCE photo.
# kind: 'patch' = a sewn/pinned object that lifts off the leather; 'paint' = painted or studded area lit by a lamp.
# shapes: ('e', cx, cy, rx, ry, rotDeg) | ('r', x, y, w, h) | ('p', [(x, y), ...])
import os
SP = os.environ.get('JACKET_SRC', 'sources/')  # canva_src/03.webp, dl/jk_rockers.jpg ... live here

JACKETS = [
    dict(id='brian', src=SP + 'canva_src/03.webp', crop=(430, 100, 1680, 1476), hot=[
        ('name', 'paint', [('r', 745, 655, 560, 92)]),
        ('fiftynine', 'patch', [('e', 953, 765, 48, 47, 0)]),
        ('join', 'paint', [('r', 745, 738, 585, 115)]),
        ('guess', 'paint', [('r', 748, 855, 150, 150)]),
        ('over', 'paint', [('r', 898, 855, 202, 155)]),
        ('felix', 'paint', [('r', 1100, 850, 205, 160)]),
        ('biffo', 'paint', [('r', 748, 1005, 150, 160)]),
        ('marples', 'paint', [('r', 898, 1010, 205, 160)]),
        ('dennis', 'paint', [('r', 1103, 1010, 202, 160)]),
        ('wanted', 'paint', [('r', 775, 1240, 535, 85)]),
        ('good', 'paint', [('r', 790, 1312, 505, 95)]),
    ]),
    dict(id='wot', src=SP + 'canva_src/01.webp', crop=None, hot=[
        ('slogan', 'paint', [('r', 640, 470, 515, 130)]),
        ('tiger', 'paint', [('r', 695, 580, 375, 310)]),
        ('collar', 'patch', [('r', 780, 370, 215, 80)]),
        ('belt', 'patch', [('r', 690, 995, 360, 95)]),
        ('helmet', 'patch', [('e', 1290, 905, 62, 102, 0)]),
        ('machine', 'paint', [('r', 1090, 1090, 821, 830)]),
        ('forecourt', 'paint', [('r', 0, 880, 440, 300)]),
    ]),
    dict(id='places', src=SP + 'canva_src/06.webp', crop=None, hot=[
        ('tab', 'patch', [('r', 203, 272, 210, 30)]),
        ('west', 'paint', [('r', 55, 350, 140, 155)]),
        ('east', 'paint', [('r', 455, 350, 105, 170)]),
        ('norton', 'paint', [('r', 205, 392, 230, 65)]),
        ('easy', 'patch', [('e', 312, 357, 44, 40, 0)]),
        ('redditch', 'paint', [('r', 270, 500, 110, 32)]),
        ('fastback', 'paint', [('r', 280, 686, 125, 32)]),
        ('kuhn', 'patch', [('e', 466, 703, 36, 36, 0)]),
        ('chains', 'paint', [('r', 0, 520, 95, 300)]),
    ]),
    dict(id='reunion', src=SP + 'dl/jk_rockers.jpg', crop=(250, 600, 1950, 2448), hot=[
        ('party', 'patch', [('e', 745, 1057, 102, 60, -8)]),
        ('ace', 'patch', [('e', 905, 1385, 252, 250, 0)]),
        ('winter', 'patch', [('e', 868, 1793, 135, 143, 0)]),
        ('cards', 'patch', [('p', [(1040, 1688), (1233, 1690), (1232, 1910), (1062, 1918)])]),
        ('club', 'patch', [('p', [(642, 1907), (1067, 1985), (1060, 2077), (642, 2002)])]),
        ('rocker', 'patch', [('e', 845, 2281, 278, 152, 3)]),
        ('tank', 'paint', [('e', 1660, 1040, 150, 125, 0)]),
    ]),
    dict(id='goodwood', src=SP + 'dl/jk_pinup.jpg', crop=None, hot=[
        ('collar', 'paint', [('p', [(348, 420), (530, 420), (525, 490), (470, 515), (410, 515), (355, 488)])]),
        ('fiftynine', 'patch', [('e', 810, 712, 28, 58, 12), ('e', 302, 685, 13, 13, 0), ('e', 480, 851, 19, 19, 0)]),
        ('ace', 'patch', [('e', 267, 552, 17, 17, 0), ('e', 300, 547, 17, 17, 0), ('e', 386, 757, 20, 20, 0), ('e', 477, 743, 21, 21, 0)]),
        ('owners', 'patch', [('e', 527, 664, 25, 25, 0), ('e', 617, 625, 22, 22, 0), ('e', 245, 740, 24, 24, 0), ('e', 430, 1057, 25, 25, 0), ('e', 436, 1187, 25, 25, 0), ('e', 432, 1125, 23, 23, 0)]),
        ('oil', 'patch', [('e', 532, 834, 22, 22, 0), ('e', 474, 900, 20, 20, 0), ('e', 428, 929, 30, 30, 0), ('e', 556, 1013, 21, 14, 0), ('r', 538, 1036, 48, 30), ('r', 488, 1040, 46, 28)]),
        ('lost', 'patch', [('e', 516, 1211, 19, 12, 0), ('e', 596, 1206, 18, 13, 0)]),
        ('goodwood', 'patch', [('p', [(757, 812), (860, 800), (878, 945), (772, 955)]), ('r', 556, 1100, 64, 20)]),
        ('tab', 'patch', [('p', [(738, 625), (768, 592), (810, 600), (808, 640), (762, 656)])]),
    ]),
]
