"""Generates the PNG app icons (PWA) from the same design as assets/icons/icon.svg.
Run once after changing the design:  python tools/make_icons.py   (needs Pillow)"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "assets" / "icons"
STOPS = [(0.0, (0x43, 0x38, 0xCA)), (0.6, (0x6D, 0x28, 0xD9)), (1.0, (0x0F, 0x76, 0x6E))]
SIGMA = [(168, 136), (352, 136), (352, 180), (230, 180), (304, 256), (230, 332), (356, 332),
         (356, 376), (168, 376), (168, 336), (252, 256), (168, 176)]


def colour(t):
    for (t0, c0), (t1, c1) in zip(STOPS, STOPS[1:]):
        if t <= t1:
            f = (t - t0) / (t1 - t0)
            return tuple(round(a + (b - a) * f) for a, b in zip(c0, c1))
    return STOPS[-1][1]


def make(size, maskable=False):
    s = 4  # supersampling for smooth edges
    big = 512 * s
    grad = Image.new("RGB", (big, big))
    px = grad.load()
    for y in range(0, big, s):
        for x in range(0, big, s):
            c = colour((x + y) / (2 * big))
            for dy in range(s):
                for dx in range(s):
                    px[x + dx, y + dy] = c
    mask = Image.new("L", (big, big), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, big - 1, big - 1], radius=0 if maskable else 112 * s, fill=255)
    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    img.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(img)
    k = 0.8 if maskable else 1.0  # maskable icons keep content in the safe zone
    off = 256 * (1 - k)
    pts = [((x * k + off) * s, (y * k + off) * s) for x, y in SIGMA]
    d.polygon(pts, fill="white")
    cx, cy, r = (380 * k + off) * s, (380 * k + off) * s, 34 * k * s
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(0x5E, 0xEA, 0xD4))
    return img.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    make(192).save(OUT / "icon-192.png", optimize=True)
    make(512).save(OUT / "icon-512.png", optimize=True)
    make(512, maskable=True).save(OUT / "icon-maskable-512.png", optimize=True)
    print("icons written to", OUT)
