import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import make_icons as mi

OUT = mi.ROOT / 'bot' / 'webapp'
SS = 4
FACES = {
    'lily': {
        'src': mi.BUST, 'view': mi.AVATAR_VIEW, 'pal': mi.YELLOW, 'line': (62, 24, 18), 'lash': True,
        'eyes': [((419, 392), (72, 53)), ((620, 384), (66, 53))],
        'arc': [((362, 402), (416, 352), (470, 400)), ((566, 397), (620, 349), (676, 393))],
        'iris': [(435, 392, 38), (603, 387, 38)],
        'brows': [((436, 312), (70, 26)), ((620, 297), (74, 32))],
        'mouth': ((527, 522), (86, 36)), 'cheek': [(402, 466), (640, 462)],
    },
    'leo': {
        'src': mi.LEO_BUST, 'view': mi.LEO_VIEW, 'pal': mi.MINT, 'line': (52, 24, 20), 'lash': False,
        'eyes': [((433, 376), (62, 41)), ((608, 372), (57, 41))],
        'arc': [((382, 388), (433, 346), (482, 386)), ((560, 384), (609, 343), (658, 380))],
        'iris': [(438, 377, 31), (598, 374, 31)],
        'brows': [((440, 321), (66, 24)), ((600, 318), (70, 28))],
        'mouth': ((522, 511), (70, 40)), 'cheek': [(405, 440), (634, 436)],
    },
}


def soft(size, center, radii, blur):
    m = Image.new('L', size, 0)
    (cx, cy), (rx, ry) = center, radii
    ImageDraw.Draw(m).ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255)
    return np.asarray(m.filter(ImageFilter.GaussianBlur(blur)), np.float32) / 255


def skin(rgb, center, radii):
    h, w = rgb.shape[:2]
    mask = soft((w, h), center, radii, 0) > 0.5
    (cx, cy), (rx, ry) = center, radii
    x0, x1, y0, y1 = cx - rx - 8, cx + rx + 9, cy - ry - 8, cy + ry + 9
    box, m = rgb[y0:y1, x0:x1].copy(), mask[y0:y1, x0:x1]
    tone = np.median(rgb[430:470, 490:510].reshape(-1, 3), axis=0)
    bad = (np.abs(box - tone).max(axis=2) > 62) & ~m
    fill = box.copy()
    fill[m | bad] = tone
    for _ in range(1800):
        blur = cv2.blur(fill, (3, 3))
        fill[m] = blur[m]
    a = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.6)[..., None]
    rgb[y0:y1, x0:x1] = box * (1 - a) + fill * a


def warp(rgb, center, radii, move=(0, 0), zoom=1.0):
    h, w = rgb.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xx - center[0]) / radii[0]) ** 2 + ((yy - center[1]) / radii[1]) ** 2)
    f = np.clip(1 - d, 0, 1)
    f = f * f * (3 - 2 * f)
    k = 1 - (1 - 1 / zoom) * f
    mx = center[0] + (xx - center[0]) * k - move[0] * f
    my = center[1] + (yy - center[1]) * k - move[1] * f
    return cv2.remap(rgb, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def bezier(p, n=60):
    t = np.linspace(0, 1, n)[:, None]
    p = np.asarray(p, np.float32)
    if len(p) == 3:
        q = 2 * p[1] - (p[0] + p[2]) / 2
        return (1 - t) ** 2 * p[0] + 2 * (1 - t) * t * q + t ** 2 * p[2]
    return (1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t ** 2 * p[2] + t ** 3 * p[3]


def layer(rgb, paint):
    h, w = rgb.shape[:2]
    im = Image.new('RGBA', (w * SS, h * SS), (0, 0, 0, 0))
    paint(ImageDraw.Draw(im))
    im = im.resize((w, h), Image.Resampling.LANCZOS)
    a = np.asarray(im, np.float32)
    al = a[..., 3:4] / 255
    rgb[:] = rgb * (1 - al) + a[..., :3] * al


def stroke(d, pts, width, color, ends=(0.25, 0.25)):
    n = len(pts)
    for i, (x, y) in enumerate(pts):
        t = i / (n - 1)
        e = ends[0] * (1 - t) + ends[1] * t
        r = width * (e + (1 - e) * np.sin(np.pi * t) ** 0.6) * SS / 2
        d.ellipse((x * SS - r, y * SS - r, x * SS + r, y * SS + r), fill=color + (255,))


def happy_eyes(rgb, f):
    for eye in f['eyes']:
        skin(rgb, *eye)

    def paint(d):
        for side, arc in enumerate(f['arc']):
            pts = bezier(arc, 240)
            stroke(d, pts, 11, f['line'])
            if f['lash']:
                ex, ey = arc[0] if side == 0 else arc[2]
                s = -1 if side == 0 else 1
                for dx, dy, up in ((14, -4, 0), (15, -16, -11), (10, -24, -22)):
                    ox = ex - s * abs(up) * 0.75
                    oy = ey + up
                    stroke(d, bezier(((ox, oy), (ox + s * dx * 0.6, oy + dy * 0.35), (ox + s * dx, oy + dy)), 60), 6, f['line'], (1, 0.15))
    layer(rgb, paint)


def blush(rgb, f, power):
    h, w = rgb.shape[:2]
    for c in f['cheek']:
        a = soft((w, h), c, (36, 20), 13)[..., None] * power
        rgb[:] = rgb * (1 - a) + np.array((255, 122, 122), np.float32) * a


def open_smile(rgb, f, wide=48, deep=40):
    (cx, cy), _ = f['mouth']
    skin(rgb, *f['mouth'])
    top = cy - 12
    upper = bezier(((cx - wide, top - 4), (cx, top + 7), (cx + wide, top - 4)), 80)
    lower = bezier(((cx + wide, top - 4), (cx + wide * 0.72, top + deep * 1.32), (cx - wide * 0.72, top + deep * 1.32), (cx - wide, top - 4)), 80)
    shape = np.concatenate([upper, lower]) * SS
    h, w = rgb.shape[:2]
    m = Image.new('L', (w * SS, h * SS), 0)
    ImageDraw.Draw(m).polygon([tuple(p) for p in shape], fill=255)
    im = Image.new('RGBA', m.size, (120, 22, 34, 255))
    d = ImageDraw.Draw(im)
    d.ellipse(((cx - wide * 0.62) * SS, (top + deep * 0.52) * SS, (cx + wide * 0.62) * SS, (top + deep * 1.6) * SS), fill=(240, 104, 112, 255))
    teeth = np.concatenate([upper + (0, -3), bezier(((cx + wide * 0.86, top + 5), (cx, top + 19), (cx - wide * 0.86, top + 5)), 80)]) * SS
    d.polygon([tuple(p) for p in teeth], fill=(255, 252, 250, 255))
    im.putalpha(m)
    im = np.asarray(im.resize((w, h), Image.Resampling.LANCZOS), np.float32)
    al = im[..., 3:4] / 255
    rgb[:] = rgb * (1 - al) + im[..., :3] * al

    def lips(d):
        stroke(d, lower, 4.5, (226, 104, 104), (0.5, 0.5))
        stroke(d, upper, 4.5, (132, 44, 40), (0.7, 0.7))
        stroke(d, bezier(((cx - wide - 6, top - 9), (cx - wide - 1, top - 5), (cx - wide + 3, top - 2)), 40), 4, (132, 44, 40), (0.2, 0.9))
        stroke(d, bezier(((cx + wide + 6, top - 9), (cx + wide + 1, top - 5), (cx + wide - 3, top - 2)), 40), 4, (132, 44, 40), (0.2, 0.9))
    layer(rgb, lips)


def round_mouth(rgb, f):
    (cx, cy), _ = f['mouth']
    skin(rgb, *f['mouth'])

    def paint(d):
        def el(rx, ry, dy, c):
            d.ellipse(((cx - rx) * SS, (cy + dy - ry) * SS, (cx + rx) * SS, (cy + dy + ry) * SS), fill=c + (255,))
        el(21, 25, 1, (232, 112, 110))
        el(16.5, 20.5, 1, (112, 20, 32))
        el(11, 8, 12, (232, 98, 106))
    layer(rgb, paint)


def small_mouth(rgb, f, pts, width=6):
    (cx, cy), _ = f['mouth']
    skin(rgb, *f['mouth'])
    curve = bezier([(cx + x, cy + y) for x, y in pts], 160)

    def paint(d):
        stroke(d, curve + (0, 4), width * 1.5, (240, 150, 142), (0.2, 0.2))
        stroke(d, curve, width * 0.72, (140, 48, 44), (0.35, 0.35))
    layer(rgb, paint)


def look(rgb, f, dx, dy):
    src = rgb.copy()
    h, w = rgb.shape[:2]
    for (ix, iy, r), eye in zip(f['iris'], f['eyes']):
        (ex, ey), (rx, ry) = eye
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        lum = src.mean(axis=2)
        inside = ((xx - ex) / (rx * 0.8)) ** 2 + ((yy - ey) / (ry * 0.86)) ** 2 < 1
        white = (src.min(axis=2) > 205) & (src.max(axis=2) - src.min(axis=2) < 42)
        ball_area = (np.abs(xx - ix) < r) & (((xx - ix) / r) ** 2 + ((yy - iy) / (r * 1.02)) ** 2 < 1)
        opening = (white | ball_area) & (inside | ball_area)
        lid = (lum < 70) & (yy < iy - r * 0.55)
        parts, _ = cv2.findContours(opening.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        pts = np.concatenate([c for c in parts if cv2.contourArea(c) > 60])
        hull = np.zeros((h, w), np.uint8)
        cv2.fillPoly(hull, [cv2.convexHull(pts)], 1)
        opening = (cv2.GaussianBlur(hull.astype(np.float32), (0, 0), 3) > 0.5).astype(np.uint8)
        opening[lid] = 0
        a = cv2.GaussianBlur(opening.astype(np.float32), (0, 0), 1.0)[..., None]
        shade = np.clip((yy - (iy - r)) / (r * 0.9), 0, 1)[..., None]
        ball = np.array((206, 190, 200), np.float32) * (1 - shade) + np.array((252, 247, 250), np.float32) * shade
        shifted = cv2.warpAffine(src, np.float32([[1, 0, dx], [0, 1, dy]]), (w, h))
        di = np.sqrt((xx - ix - dx) ** 2 + (yy - iy - dy) ** 2)
        disc = np.clip(r - di, 0, 1)[..., None]
        eyeball = ball * (1 - disc) + shifted * disc
        rgb[:] = rgb * (1 - a) + eyeball * a
        edge = cv2.GaussianBlur((opening - cv2.erode(opening, np.ones((3, 3), np.uint8))).astype(np.float32), (0, 0), 0.9)
        edge = (np.clip(edge * 0.75, 0, 1) * (yy > iy + r * 0.2))[..., None]
        rgb[:] = rgb * (1 - edge) + np.array((176, 98, 84), np.float32) * edge


def close_lids(rgb, f):
    for eye in f['eyes']:
        skin(rgb, *eye)

    def paint(d):
        for a, b, c in f['arc']:
            low = b[1] + (a[1] + c[1] - 2 * b[1]) * 0.98
            stroke(d, bezier(((a[0], low - 9), (b[0], low + 7), (c[0], low - 9)), 200), 8, f['line'], (0.5, 0.5))
    layer(rgb, paint)


def mood(name, kind, mouth=True):
    f = FACES[name]
    im = Image.open(f['src']).convert('RGBA')
    alpha = im.split()[3]
    rgb = np.asarray(im.convert('RGB'), np.float32).copy()
    if kind == 'happy':
        happy_eyes(rgb, f)
        open_smile(rgb, f) if mouth else None
        blush(rgb, f, 0.34)
        for b, r in f['brows']:
            rgb = warp(rgb, b, (r[0] * 1.5, r[1] * 1.9), (0, -8))
    elif kind == 'wow':
        round_mouth(rgb, f) if mouth else None
        for (c, r) in f['eyes']:
            rgb = warp(rgb, c, (r[0] * 1.55, r[1] * 1.7), zoom=1.16)
        for b, r in f['brows']:
            rgb = warp(rgb, b, (r[0] * 1.5, r[1] * 2.1), (0, -15))
        blush(rgb, f, 0.18)
    elif kind == 'think':
        look(rgb, f, 11, -11)
        small_mouth(rgb, f, ((-24, 5), (2, 1), (30, -7)))
        rgb = warp(rgb, f['brows'][1][0], (108, 60), (0, -14))
        rgb = warp(rgb, f['brows'][0][0], (100, 46), (4, 6))
    elif kind == 'care':
        small_mouth(rgb, f, ((-30, -3), (0, 8), (30, -3)))
        lx, ly = f['brows'][0][0]
        rx, ry = f['brows'][1][0]
        rgb = warp(rgb, (lx + 32, ly + 2), (66, 48), (0, -10))
        rgb = warp(rgb, (rx - 40, ry + 6), (70, 52), (0, -13))
        rgb = warp(rgb, (rx + 34, ry + 2), (64, 44), (0, 7))
        blush(rgb, f, 0.12)
    elif kind == 'blink':
        close_lids(rgb, f)
    if not mouth:
        skin(rgb, *f['mouth'])
    out = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).convert('RGBA')
    out.putalpha(alpha)
    return out, f


MOODS = ('happy', 'wow', 'think', 'care')
FACE_KINDS = ('calm', 'happy', 'wow', 'care', 'blink')


if __name__ == '__main__':
    for who in FACES:
        for kind in MOODS:
            src, f = mood(who, kind)
            path = OUT / f'{who}_{kind}.webp'
            mi.render(440, f['view'], f['pal'], src=src).convert('RGB').save(path, 'WEBP', quality=84, method=6)
            print(path.relative_to(mi.ROOT), path.stat().st_size)
        for kind in FACE_KINDS:
            src, f = mood(who, kind, mouth=False)
            path = OUT / f'{who}_face_{kind}.webp'
            mi.render(440, f['view'], f['pal'], src=src).convert('RGB').save(path, 'WEBP', quality=84, method=6)
            print(path.relative_to(mi.ROOT), path.stat().st_size)
