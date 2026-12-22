"""Shared photo steps. The browser version must match prep() exactly."""
import io
import numpy as np
from PIL import Image, ImageOps

MEAN = np.array([0.48145466, 0.4578275, 0.40821073], np.float32)
STD = np.array([0.26862954, 0.26130258, 0.27577711], np.float32)
VIEWS = ("orig", "light", "heavy")
HUB = "buildborderless/CommunityForensics-DeepfakeDet-ViT"


def jpeg(im, q):
    o = io.BytesIO()
    im.save(o, "JPEG", quality=q)
    return Image.open(io.BytesIO(o.getvalue())).convert("RGB")


def load(path_or_bytes):
    f = io.BytesIO(path_or_bytes) if isinstance(path_or_bytes, bytes) else path_or_bytes
    return ImageOps.exif_transpose(Image.open(f)).convert("RGB")


def same_format(im):
    """Training only: same size and same saving for every photo, so size and format give nothing away."""
    w, h = im.size
    k = 256 / min(w, h)
    return jpeg(im.resize((round(w * k), round(h * k)), Image.LANCZOS), 92)


def light(im):
    """Small change: crop 4% off each side, shrink a little, save again. Also the stability test."""
    w, h = im.size
    im = im.crop((int(w * .04), int(h * .04), int(w * .96), int(h * .96)))
    return jpeg(im.resize((int(w * .9), int(h * .9)), Image.LANCZOS), 85)


def heavy(im):
    w, h = im.size
    return jpeg(jpeg(im.resize((int(w * .75), int(h * .75)), Image.LANCZOS), 40), 40)


def prep(im):
    """Shortest side 440, centre crop 384, CLIP normalisation, CHW float32."""
    w, h = im.size
    k = 440 / min(w, h)
    im = im.resize((round(w * k), round(h * k)), Image.BICUBIC)
    w, h = im.size
    l, t = (w - 384) // 2, (h - 384) // 2
    return ((np.asarray(im.crop((l, t, l + 384, t + 384)), np.float32) / 255 - MEAN) / STD).transpose(2, 0, 1)
