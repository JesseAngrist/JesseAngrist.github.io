"""Bring cool colour into Mesdag's Zonsondergang without repainting it.

    python3 tools/cool_sonzondergang.py SOURCE OUT.jpg [strength]

Every pixel in the original is warm, but not equally so: the clouds, the haze on
the horizon and the wet foreground are greyer than the sky around them. The
filter works in OKLab. It finds how much cooler each pixel already is than other
pixels of the same lightness, adds a little weight for shade, and moves only
those pixels toward blue-violet. Lightness is never changed, and the sun and its
reflection are masked out, so the drawing, brushwork and glow stay as they were.
Needs numpy and Pillow.
"""
import io
import sys

import numpy as np
from PIL import Image, ImageCms, ImageFilter

SUN = (0.4775, 0.575)        # the sun's centre, as a fraction of width and height
COOL = (0.001, -0.044)       # the OKLab a, b that cooled pixels move toward

M1 = np.array([[.4122214708, .5363325363, .0514459929],
               [.2119034982, .6806995451, .1073969566],
               [.0883024619, .2817188376, .6299787005]], np.float32)
M2 = np.array([[.2104542553, .7936177850, -.0040720468],
               [1.9779984951, -2.4285922050, .4505937099],
               [.0259040371, .7827717662, -.8086757660]], np.float32)


def to_lab(rgb):
    c = rgb.astype(np.float32) / 255
    c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    return np.cbrt(c @ M1.T) @ M2.T


def to_rgb(lab):
    c = ((lab @ np.linalg.inv(M2).T.astype(np.float32)) ** 3) @ np.linalg.inv(M1).T.astype(np.float32)
    c = np.clip(c, 0, 1)
    c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
    return (c * 255 + .5).astype(np.uint8)


def smooth(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def blur(x, radius):
    lo, hi = float(x.min()), float(x.max())
    im = Image.fromarray(((x - lo) / (hi - lo + 1e-9) * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(radius)), np.float32) / 255 * (hi - lo) + lo


def load_srgb(path):
    im = Image.open(path)
    icc = im.info.get("icc_profile")
    im = im.convert("RGB")
    if icc:
        im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)),
                                       ImageCms.createProfile("sRGB"))
    return im


def cool(im, strength=0.75):
    lab = to_lab(np.asarray(im))
    h, w = lab.shape[:2]
    L, b = lab[..., 0], lab[..., 2]

    # How much less yellow is this pixel than others of the same lightness?
    fit = np.polynomial.Polynomial.fit(L[::7, ::7].ravel(), b[::7, ::7].ravel(), 3)
    cooler = fit(L).astype(np.float32) - b
    cooler = .5 * cooler + .5 * blur(cooler, w / 240)   # follow strokes, not grain
    grey = smooth(-.002, .030, cooler)
    shade = 1 - smooth(.56, .76, L)

    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    dx, dy = (x / w - SUN[0]) * w / h, y / h - SUN[1]
    sun = 1 - smooth(.10, .42, np.hypot(dx, dy))
    path = (1 - smooth(.02, .07, np.abs(dx))) * (dy > .17)
    guard = (1 - sun) * (1 - path)

    k = np.clip((.80 * grey + .28 * shade) * guard * strength, 0, .92)[..., None]
    lab[..., 1:] = lab[..., 1:] * (1 - k) + np.array(COOL, np.float32) * k
    return Image.fromarray(to_rgb(lab))


if __name__ == "__main__":
    src, out = sys.argv[1:3]
    s = float(sys.argv[3]) if len(sys.argv) > 3 else 0.75
    cool(load_srgb(src), s).save(out, quality=90, subsampling=0, progressive=True)
