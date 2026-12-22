"""Writes engine/src/photo/fixtures/resize.json: Pillow's resize of a small random image, for the TypeScript port to match.

    python engine/scripts/make_resize_fixture.py
"""
import base64, json, pathlib
import numpy as np
from PIL import Image

rng = np.random.default_rng(7)
src = Image.fromarray(rng.integers(0, 256, (23, 37, 3), dtype=np.uint8), "RGB")
cases = []
for name, f in (("lanczos", Image.LANCZOS), ("bicubic", Image.BICUBIC)):
    for size in ((17, 11), (64, 40), (37, 9), (5, 23)):
        out = src.resize(size, f)
        cases.append({"filter": name, "width": size[0], "height": size[1], "data": base64.b64encode(out.tobytes()).decode()})
fixture = {"width": 37, "height": 23, "data": base64.b64encode(src.tobytes()).decode(), "cases": cases}
path = pathlib.Path(__file__).resolve().parents[1] / "src/photo/fixtures/resize.json"
path.write_text(json.dumps(fixture) + "\n")
print("wrote", path)
