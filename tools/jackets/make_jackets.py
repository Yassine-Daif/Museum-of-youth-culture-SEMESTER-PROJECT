# Usage: JACKET_SRC=<folder of source photos>/ python make_jackets.py <ton-ups/public/jackets>
# Builds the jacket room assets: for each photo a web print, a subject matte (rembg) for the parallax layer,
# one anti-aliased cut-out per hotspot (exact shape), a sharp zoom for the museum label, and an SVG outline.
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from jackets_spec import JACKETS

OUT = sys.argv[1]  # ton-ups/public/jackets
MAXH = 1500
SS = 4  # supersampling for mask edges

try:
    from rembg import remove, new_session
    SESSION = new_session(os.environ.get('REMBG_MODEL', 'isnet-general-use'))
except Exception as e:  # rembg optional
    print('rembg unavailable:', e)
    SESSION = None


def shape_pts(sh, t):
    if sh[0] == 'r':
        _, x, y, w, h = sh
        p = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
    elif sh[0] == 'p':
        p = sh[1]
    else:
        _, cx, cy, rx, ry, rot = sh
        a = math.radians(rot)
        p = [(cx + rx * math.cos(u) * math.cos(a) - ry * math.sin(u) * math.sin(a),
              cy + rx * math.cos(u) * math.sin(a) + ry * math.sin(u) * math.cos(a))
             for u in [i / 96 * 2 * math.pi for i in range(96)]]
    return [t(x, y) for x, y in p]


def svg_path(sh, t):
    if sh[0] == 'e':
        _, cx, cy, rx, ry, rot = sh
        (X, Y), k = t(cx, cy), t.k
        return f'M{X - rx * k:.1f} {Y:.1f}a{rx * k:.1f} {ry * k:.1f} 0 1 0 {2 * rx * k:.1f} 0a{rx * k:.1f} {ry * k:.1f} 0 1 0 {-2 * rx * k:.1f} 0z', rot, (X, Y)
    p = shape_pts(sh, t)
    return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in p) + 'z', 0, None


os.makedirs(OUT, exist_ok=True)
manifest = []
for j in JACKETS:
    src = Image.open(j['src']).convert('RGB')
    ox, oy = 0, 0
    if j['crop']:
        ox, oy = j['crop'][0], j['crop'][1]
        src = src.crop(j['crop'])
    k = min(1.0, MAXH / src.height)
    W, H = round(src.width * k), round(src.height * k)
    web = src.resize((W, H), Image.LANCZOS)

    class T:
        def __call__(self, x, y):
            return ((x - ox) * k, (y - oy) * k)
    t = T(); t.k = k

    d = os.path.join(OUT, j['id'])
    os.makedirs(d, exist_ok=True)
    web.save(os.path.join(d, 'photo.webp'), quality=82, method=6)
    th = web.copy(); th.thumbnail((320, 320), Image.LANCZOS)
    th.save(os.path.join(d, 'thumb.webp'), quality=80, method=6)

    if SESSION is not None:
        matte = remove(web, session=SESSION, only_mask=True).convert('L')
        matte = matte.filter(ImageFilter.GaussianBlur(0.8))
        # firm up the edge: drop the half-transparent ghosts rembg leaves on background figures
        matte = matte.point([0 if v < 70 else 255 if v > 190 else round((v - 70) / 120 * 255) for v in range(256)])
        sub = web.copy(); sub.putalpha(matte)
        bb = matte.point(lambda v: 255 if v > 8 else 0).getbbox()
        sub.crop(bb).save(os.path.join(d, 'subject.webp'), quality=84, method=6)
        subject = {'x': bb[0], 'y': bb[1], 'w': bb[2] - bb[0], 'h': bb[3] - bb[1]}
    else:
        subject = None

    hots = []
    for hid, kind, shapes in j['hot']:
        big = Image.new('L', (W * SS, H * SS), 0)
        dr = ImageDraw.Draw(big)
        paths = []
        for sh in shapes:
            dr.polygon([(x * SS, y * SS) for x, y in shape_pts(sh, t)], fill=255)
            paths.append(svg_path(sh, t))
        mask = big.resize((W, H), Image.LANCZOS)
        x0, y0, x1, y1 = mask.getbbox()
        pad = 2
        x0, y0, x1, y1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)
        cut = web.crop((x0, y0, x1, y1)).convert('RGBA')
        cut.putalpha(mask.crop((x0, y0, x1, y1)))
        cut.save(os.path.join(d, f'h-{hid}.webp'), quality=88, method=6)
        # sharp zoom from the full-resolution source for the label, max 1000px
        sx0, sy0 = x0 / k, y0 / k
        sx1, sy1 = x1 / k, y1 / k
        m = 0.08 * max(sx1 - sx0, sy1 - sy0)
        zb = (max(0, int(sx0 - m)), max(0, int(sy0 - m)), min(src.width, int(sx1 + m)), min(src.height, int(sy1 + m)))
        z = src.crop(zb)
        z.thumbnail((1000, 1000), Image.LANCZOS)
        z.save(os.path.join(d, f'z-{hid}.webp'), quality=86, method=6)
        hots.append({'id': hid, 'kind': kind, 'box': [x0, y0, x1 - x0, y1 - y0],
                     'paths': [{'d': p, 'rot': r, 'c': c} for p, r, c in paths]})
    manifest.append({'id': j['id'], 'w': W, 'h': H, 'subject': subject, 'hot': hots})
    print(j['id'], W, H, len(hots), 'subject' if subject else '-')

json.dump(manifest, open(os.path.join(OUT, 'jackets.json'), 'w'), separators=(',', ':'))
