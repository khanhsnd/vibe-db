# Draws build/appicon.png and build/windows/icon.ico. Run: python3 build/appicon.py build && mv build/icon.ico build/windows/ (needs Pillow).
import sys
from PIL import Image, ImageDraw, ImageFilter

S = 2048  # supersampled canvas, downscaled at the end

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
def hexc(h): h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def gradient(size, c1, c2, horizontal=False):
    w, h = size
    g = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(g)
    n = w if horizontal else h
    for i in range(n):
        c = lerp(c1, c2, i / max(1, n - 1))
        if horizontal: d.line([(i, 0), (i, h)], fill=c)
        else: d.line([(0, i), (w, i)], fill=c)
    return g

def paste_masked(base, fill, mask):
    base.paste(fill, (0, 0), mask)

def make(margin_frac, stack_scale):
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    m = int(S * margin_frac)
    # Tile: deep blue -> indigo diagonal-ish (vertical) gradient
    tile_mask = Image.new('L', (S, S), 0)
    ImageDraw.Draw(tile_mask).rounded_rectangle([m, m, S - m, S - m], radius=int((S - 2 * m) * 0.23), fill=255)
    tile = gradient((S, S), hexc('#3B5BFF'), hexc('#1E1B6E'))
    img.paste(tile, (0, 0), tile_mask)
    # Soft highlight at the top of the tile
    hl = Image.new('L', (S, S), 0)
    ImageDraw.Draw(hl).ellipse([-S * 0.2, -S * 0.75, S * 1.2, S * 0.42], fill=34)
    hl = hl.filter(ImageFilter.GaussianBlur(S * 0.03))
    hl = Image.composite(hl, Image.new('L', (S, S), 0), tile_mask)
    img.paste(Image.new('RGB', (S, S), (255, 255, 255)), (0, 0), hl)

    # Database stack: three cylinders
    cx = S / 2
    W = S * 0.62 * stack_scale        # disc width
    ry = W * 0.17                      # ellipse half-height
    body = S * 0.155 * stack_scale     # body height of each disc
    gap = S * 0.035 * stack_scale
    total = 3 * body + 2 * gap + 2 * ry
    top0 = S / 2 - total / 2 + ry + S * 0.005
    colors = [  # (top face, body left, body right)
        ('#A5F3FC', '#22D3EE', '#0891B2'),
        ('#A7F3D0', '#34D399', '#059669'),
        ('#FBCFE8', '#F472B6', '#C026D3'),
    ]
    x0, x1 = cx - W / 2, cx + W / 2
    # draw bottom disc first so upper ones overlap
    for i in reversed(range(3)):
        topc, bl, br = map(hexc, colors[i])
        yt = top0 + i * (body + gap)
        yb = yt + body
        # shadow under the disc
        sh = Image.new('L', (S, S), 0)
        ImageDraw.Draw(sh).ellipse([x0 + W * 0.02, yb - ry + S * 0.025, x1 - W * 0.02, yb + ry + S * 0.025], fill=110)
        sh = sh.filter(ImageFilter.GaussianBlur(S * 0.012))
        img.paste(Image.new('RGB', (S, S), (10, 8, 50)), (0, 0), sh)
        # body = rect + bottom ellipse
        mask = Image.new('L', (S, S), 0)
        d = ImageDraw.Draw(mask)
        d.rectangle([x0, yt, x1, yb], fill=255)
        d.ellipse([x0, yb - ry, x1, yb + ry], fill=255)
        img.paste(gradient((S, S), bl, br, horizontal=False) if False else _hgrad(bl, br, x0, x1), (0, 0), mask)
        # top face
        tmask = Image.new('L', (S, S), 0)
        ImageDraw.Draw(tmask).ellipse([x0, yt - ry, x1, yt + ry], fill=255)
        img.paste(_hgrad(lerp(topc, (255, 255, 255), 0.25), topc, x0, x1), (0, 0), tmask)
        # rim line between top face and body
        rim = Image.new('L', (S, S), 0)
        ImageDraw.Draw(rim).arc([x0, yt - ry, x1, yt + ry], 0, 180, fill=255, width=int(S * 0.006))
        img.paste(Image.new('RGB', (S, S), (255, 255, 255)), (0, 0), rim.point(lambda v: v * 0.55))
        # status dots
        r = S * 0.021 * stack_scale
        dy = yt + body * 0.5 + ry * 0.7
        for k in range(3):
            dx = x1 - W * 0.13 - k * r * 3.1
            ImageDraw.Draw(img).ellipse([dx - r, dy - r, dx + r, dy + r], fill=(255, 255, 255, 255))
    return img

def _hgrad(c1, c2, x0, x1):
    g = Image.new('RGB', (S, S), c1)
    d = ImageDraw.Draw(g)
    for x in range(int(x0), int(x1) + 1):
        d.line([(x, 0), (x, S)], fill=lerp(c1, c2, (x - x0) / (x1 - x0)))
    return g

out = sys.argv[1]
big = make(0.035, 1.0)
big.resize((512, 512), Image.LANCZOS).save(f'{out}/appicon.png')
# Small sizes: less margin, bigger stack so it reads at 16-32 px
small = make(0.0, 1.12)
sizes = {}
for n in (256, 128, 64, 48):
    sizes[n] = big.resize((n, n), Image.LANCZOS)
for n in (32, 16):
    sizes[n] = small.resize((n, n), Image.LANCZOS)
sizes[256].save(f'{out}/icon.ico', format='ICO', sizes=[(n, n) for n in (16, 32, 48, 64, 128, 256)],
                append_images=[sizes[n] for n in (16, 32, 48, 64, 128)])
# preview strip on light and dark backgrounds
pv = Image.new('RGB', (560, 200), (240, 240, 240))
pv.paste((32, 32, 36), [0, 100, 560, 200])
x = 10
for n in (16, 24, 32, 48, 64):
    im = sizes.get(n) or small.resize((n, n), Image.LANCZOS) if n < 48 else sizes[n]
    pv.paste(im, (x, 50 - n // 2), im); pv.paste(im, (x, 150 - n // 2), im); x += n + 30
pv.paste(big.resize((90, 90), Image.LANCZOS), (x, 5), big.resize((90, 90), Image.LANCZOS))
pv.save(f'{out}/preview.png')
