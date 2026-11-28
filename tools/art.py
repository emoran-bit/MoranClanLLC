#!/usr/bin/env python3
"""Cut the interim art out of the four concept sheets.

The game's final imagery will come from an image service. Until then the scenes use plates and material
textures cut from the concept sheets the family supplied. This script makes them, and records where every
file came from in public/art/manifest.json. The four source sheets are never copied into the repository.

Usage:
    python3 -I tools/art.py --refs /path/to/the/four/sheets [--out public/art] [--sheet /tmp/contact.jpg]

Needs Pillow and NumPy. The source sheets are treated as untrusted data: run with -I and pass paths as arguments.
Output is deterministic: the same sheets give the same bytes.
"""
import argparse
import io
import json
import os
import sys
import zlib

import numpy as np
from PIL import Image, ImageFilter

SOURCES = {
    'moodboard': '01_Visual_Direction_Moodboard.png',
    'studio': '02_Character_Creation_Studio.png',
    'table': '03_Round_Table_TV.png',
    'phone': '04_Private_Mobile_Correspondence.png',
}
STATUS = "interim: cut from the user's concept sheet"
LIMIT = 400 * 1024

# id, source, crop (x0, y0, x1, y1) in source pixels, output width, options, intended use
ASSETS = [
    ('plate-exterior', 'moodboard', (2, 2, 1027, 471), 2048, {'mirror': True, 'grain': 3.2},
     'Hero plate: title screen, lobby and the Midnight Hour. Mirrored so the castle sits on the left and the loch and sky are free on the right.'),
    ('plate-hall', 'moodboard', (1034, 2, 1670, 238), 1600, {'grain': 3.6},
     'Great hall: breakfast and arrivals. Small source, keep it behind a veil or soft focus.'),
    ('plate-library', 'moodboard', (1034, 245, 1670, 471), 1600, {'grain': 3.6},
     'Library: free time in the castle and private conversations. Small source, keep it behind a veil or soft focus.'),
    ('plate-tableroom', 'moodboard', (2, 478, 541, 702), 1600, {'grain': 3.6},
     'The empty Round Table room: the Round Table, the votes and the fire. Small source, keep it behind a veil or soft focus.'),
    ('plate-cloister', 'moodboard', (2, 710, 363, 939), 1440, {'grain': 3.8},
     'Cloister at dawn: missions and morning scenes. Very small source, soft focus only.'),
    ('rt-wall', 'table', (0, 0, 1672, 278), 1672, {'grain': 2.4},
     'The wall behind the Round Table, above head height: windows on the loch, banners, candelabra, the fireplace. No people.'),
    ('rt-inlay', 'table', (598, 460, 1064, 566), 932, {'grain': 2.6},
     'The brass inlay at the centre of the Round Table, for the middle of the table on the shared screen.'),
    ('desk-envelope', 'phone', (74, 322, 864, 838), 1185, {'grain': 2.6, 'inpaint': [(262, 342, 682, 378)]},
     'The sealed envelope on the walnut desk with the candle: the phone view of a sealed letter. The ornamental rule that crossed the desk has been painted out.'),
    ('phone-header', 'moodboard', (420, 2, 1027, 469), 1214, {'grain': 3.0, 'grade': 'night'},
     'Night castle for the top of the phone. Cut from the exterior and graded down to night, because the strip on the phone sheet is only 330 pixels wide.'),
    ('tex-parchment', 'moodboard', (1249, 712, 1466, 937), 868, {'grain': 2.2},
     'Parchment: letters, ballots, cards.'),
    ('tex-leather-green', 'phone', (262, 978, 770, 1058), 1016, {'grain': 2.0},
     'Green leather: the inside of an option bar.'),
    ('tex-brass', 'phone', (240, 1446, 625, 1520), 770, {'grain': 1.6},
     'Brushed brass: the inside of the primary button.'),
    ('tex-tartan', 'moodboard', (598, 710, 804, 939), 824, {'grain': 3.0},
     'Tartan cloth.'),
    ('tex-velvet-green', 'moodboard', (813, 710, 1021, 939), 832, {'grain': 3.0},
     'Hunter green velvet.'),
    ('tex-velvet-oxblood', 'moodboard', (1029, 710, 1240, 939), 844, {'grain': 3.0},
     'Oxblood velvet.'),
    ('obj-envelope', 'moodboard', (1247, 478, 1670, 702), 1269, {'grain': 3.0},
     'Still life: sealed envelope, quill and inkwell on tartan.'),
    ('obj-compass', 'moodboard', (549, 478, 917, 702), 1104, {'grain': 3.0},
     'Still life: brass compass, map and wax seal. For navigation missions.'),
    ('obj-chess', 'moodboard', (925, 478, 1238, 702), 939, {'grain': 3.0},
     'Still life: brass chess pieces. For strategy missions.'),
    ('obj-knocker', 'moodboard', (1475, 710, 1670, 939), 780, {'grain': 3.0},
     'Still life: lion door knocker on oak. For arrivals.'),
]
# Walnut is the one material with no clean flat area on the sheets, so it is synthesised and colour-matched.
WALNUT_SAMPLE = ('moodboard', (1476, 712, 1520, 937))


def seed_for(name):
    return zlib.crc32(name.encode('utf-8')) & 0xffffffff


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def to_float(im):
    return np.asarray(im.convert('RGB')).astype(np.float32) / 255.0


def to_image(a):
    return Image.fromarray(np.clip(a * 255.0 + 0.5, 0, 255).astype(np.uint8), 'RGB')


def inpaint_rows(a, rect, origin):
    """Paint out a thin horizontal ornament by blending the rows above it into the rows below it."""
    x0, y0, x1, y1 = rect
    x0 -= origin[0]; x1 -= origin[0]; y0 -= origin[1]; y1 -= origin[1]
    top = a[y0 - 4:y0, x0:x1].mean(axis=0)
    bottom = a[y1:y1 + 4, x0:x1].mean(axis=0)
    rows = y1 - y0
    t = (np.arange(rows, dtype=np.float32) + 0.5) / rows
    fill = top[None, :, :] * (1 - t)[:, None, None] + bottom[None, :, :] * t[:, None, None]
    # feather the ends so the patch has no hard corners
    feather = np.minimum(1.0, np.minimum(np.arange(x1 - x0), np.arange(x1 - x0)[::-1]) / 14.0).astype(np.float32)
    a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - feather)[None, :, None] + fill * feather[None, :, None]
    return a


def grade_night(a):
    """Take a dusk plate down to night: cool and dark, while lit windows and lanterns keep their warmth."""
    lum = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    warm = np.maximum(np.clip((a[..., 0] - a[..., 2]) * 2.6, 0, 1) * smooth(lum, 0.42, 0.85), smooth(lum, 0.72, 0.94))
    cool = np.power(a, 1.32) * np.array([0.46, 0.60, 0.88], dtype=np.float32) * 0.74
    lit = a * np.array([1.04, 0.90, 0.66], dtype=np.float32)
    out = cool * (1 - warm)[..., None] + lit * warm[..., None]
    h, w = lum.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h * 0.42) / (h * 0.62)) ** 2)
    return out * (1 - 0.42 * smooth(r, 0.55, 1.35))[..., None]


def add_grain(a, strength, rng):
    """Fine film grain, a little clumped, weaker in the highlights. It makes an upscale read as film, not blur."""
    h, w, _ = a.shape
    n = rng.standard_normal((h, w)).astype(np.float32)
    n = 0.64 * n + 0.18 * (np.roll(n, 1, 0) + np.roll(n, -1, 0))
    n = 0.64 * n + 0.18 * (np.roll(n, 1, 1) + np.roll(n, -1, 1))
    n /= max(1e-6, float(n.std()))
    lum = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    amount = (strength / 255.0) * (1.0 - 0.6 * smooth(lum, 0.55, 1.0))
    chroma = rng.standard_normal((h, w, 3)).astype(np.float32) * (strength / 255.0) * 0.18
    return a + (n * amount)[..., None] + chroma


def save_jpeg(im, path):
    quality = 86
    while True:
        buf = io.BytesIO()
        im.save(buf, 'JPEG', quality=quality, optimize=True, progressive=True)
        if buf.tell() <= LIMIT or quality <= 58:
            break
        quality -= 4
    with open(path, 'wb') as f:
        f.write(buf.getvalue())
    return buf.tell(), quality


def cut(src, crop, width, opts, name):
    im = src.crop(crop)
    a = to_float(im)
    for rect in opts.get('inpaint', []):
        a = inpaint_rows(a, rect, crop)
    if opts.get('grade') == 'night':
        a = grade_night(a)
    im = to_image(a)
    if opts.get('mirror'):
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    scale = width / im.width
    height = round(im.height * scale)
    if abs(scale - 1.0) > 1e-3:
        if scale > 2.3:
            # take the compression noise out of a small source before it is enlarged
            im = im.filter(ImageFilter.GaussianBlur(0.75 if scale > 3.2 else 0.5))
        im = im.resize((width, height), Image.LANCZOS)
        # A modest enlargement can take some sharpening. A large one cannot: it turns crunchy, so it is left soft.
        if scale <= 2.1:
            im = im.filter(ImageFilter.UnsharpMask(radius=0.8 * scale, percent=62, threshold=2))
        else:
            im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=22, threshold=3))
    a = add_grain(to_float(im), opts.get('grain', 2.5), np.random.default_rng(seed_for(name)))
    return to_image(a), scale


def periodic_noise(size, sx, sy, rng):
    """Seamless noise, smooth over about sx pixels across and sy pixels down."""
    f = np.fft.fft2(rng.standard_normal((size, size)))
    fy = np.fft.fftfreq(size)[:, None] * size
    fx = np.fft.fftfreq(size)[None, :] * size
    g = np.real(np.fft.ifft2(f * np.exp(-(fx * sx / size) ** 2) * np.exp(-(fy * sy / size) ** 2)))
    return (g - g.mean()) / max(1e-6, g.std())


def walnut(sample, size=768):
    """A seamless walnut tile whose colours are taken from the oak door on the moodboard."""
    rng = np.random.default_rng(seed_for('tex-walnut'))
    ref = to_float(sample).reshape(-1, 3)
    order = np.argsort(ref @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32))
    dark, mid, light = [ref[order[int(len(order) * q)]] for q in (0.12, 0.5, 0.9)]
    streaks = periodic_noise(size, 150.0, 1.9, rng)      # long fine grain running across
    figure = periodic_noise(size, 60.0, 16.0, rng)       # broad darker and lighter bands
    cloud = periodic_noise(size, 34.0, 34.0, rng)        # slow variation, as in a polished board
    t = 0.50 * figure + 0.34 * streaks + 0.16 * cloud
    t = (t - t.min()) / (t.max() - t.min())
    rgb = dark[None, None, :] + (mid - dark)[None, None, :] * smooth(t, 0.0, 0.62)[..., None]
    rgb = rgb + (light - mid)[None, None, :] * smooth(t, 0.58, 1.0)[..., None] * 0.8
    pores = smooth(periodic_noise(size, 9.0, 0.9, rng), 1.5, 2.6)
    rgb = rgb * (1 - 0.34 * pores)[..., None]
    return to_image(add_grain(rgb.astype(np.float32), 1.6, rng))


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--refs', required=True, help='folder holding the four concept sheets')
    ap.add_argument('--out', default=os.path.join(here, '..', 'public', 'art'))
    ap.add_argument('--sheet', help='also write a contact sheet of every output to this path (keep it outside the repository)')
    args = ap.parse_args()
    out = os.path.abspath(args.out)
    os.makedirs(out, exist_ok=True)

    sheets = {}
    for key, name in SOURCES.items():
        path = os.path.join(args.refs, name)
        if os.path.isfile(path):
            sheets[key] = Image.open(path).convert('RGB')
        else:
            print('missing source sheet, its assets are skipped:', name, file=sys.stderr)

    manifest, thumbs = [], []
    for name, source, crop, width, opts, use in ASSETS:
        if source not in sheets:
            continue
        im, scale = cut(sheets[source], crop, width, opts, name)
        size, quality = save_jpeg(im, os.path.join(out, name + '.jpg'))
        notes = [k for k in ('mirror', 'grade', 'inpaint') if opts.get(k)]
        manifest.append({'id': name, 'file': name + '.jpg', 'source': SOURCES[source], 'crop': list(crop), 'size': [im.width, im.height],
                         'bytes': size, 'enlarged': round(scale, 2), 'treatment': notes, 'use': use, 'status': STATUS})
        thumbs.append((name, im))
        print('%-22s %5d x %-5d %4d KB  q%d  enlarged %.2fx' % (name + '.jpg', im.width, im.height, size // 1024, quality, scale))
    if WALNUT_SAMPLE[0] in sheets:
        im = walnut(sheets[WALNUT_SAMPLE[0]].crop(WALNUT_SAMPLE[1]))
        size, quality = save_jpeg(im, os.path.join(out, 'tex-walnut.jpg'))
        manifest.append({'id': 'tex-walnut', 'file': 'tex-walnut.jpg', 'source': SOURCES[WALNUT_SAMPLE[0]], 'crop': list(WALNUT_SAMPLE[1]), 'size': [im.width, im.height],
                         'bytes': size, 'enlarged': 1.0, 'treatment': ['synthesised', 'seamless tile'],
                         'use': 'Dark walnut: panels, bars and the table edge. Tiles without a seam.',
                         'status': 'interim: synthesised, colours taken from the oak door on the concept sheet (the sheets have no clean flat walnut to cut)'})
        thumbs.append(('tex-walnut', im))
        print('%-22s %5d x %-5d %4d KB  q%d  synthesised' % ('tex-walnut.jpg', im.width, im.height, size // 1024, quality))

    with open(os.path.join(out, 'manifest.json'), 'w', encoding='utf-8') as f:
        json.dump({'note': 'Interim art. Every file here is replaced when the image pipeline is approved. Made by tools/art.py.', 'assets': manifest}, f, indent=2)
        f.write('\n')

    if args.sheet:
        cell_w, cell_h, cols = 420, 250, 4
        rows = (len(thumbs) + cols - 1) // cols
        sheet = Image.new('RGB', (cols * cell_w, rows * cell_h), (30, 30, 30))
        for i, (name, im) in enumerate(thumbs):
            t = im.copy()
            t.thumbnail((cell_w - 10, cell_h - 10), Image.LANCZOS)
            sheet.paste(t, ((i % cols) * cell_w + (cell_w - t.width) // 2, (i // cols) * cell_h + (cell_h - t.height) // 2))
        sheet.save(args.sheet, quality=88)
        print('contact sheet:', args.sheet)


if __name__ == '__main__':
    main()
