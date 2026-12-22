"""Reference answers for one or more photos. The browser version must agree within 0.05.

    python check_photo.py ../models/photo_model_int8.onnx photo1.jpg photo2.jpg
"""
import sys
import numpy as np, onnxruntime as ort
from photo_common import light, load, prep, same_format

s = ort.InferenceSession(sys.argv[1], providers=["CPUExecutionProvider"]); i = s.get_inputs()[0].name


def chance(im):
    return float(1 / (1 + np.exp(-s.run(None, {i: prep(im)[None]})[0].reshape(-1)[0])))


for f in sys.argv[2:]:
    im = same_format(load(f))
    print(f, "AI-made chance %.3f" % chance(im), "after a small change %.3f" % chance(light(im)))
