"""Step 1 of tuning: turn photos into saved features. Slow part, safe to stop and restart.

    python embed_photos.py data --out features.npz

Folders: data/real/*.jpg   data/fake/<generator name>/*.jpg
Uses an NVIDIA GPU by itself if onnxruntime-gpu is installed (for example on Google Colab).
"""
import argparse, glob, os, sys, time
import numpy as np, onnx, onnxruntime as ort
from huggingface_hub import hf_hub_download
from photo_common import HUB, VIEWS, heavy, light, load, prep, same_format

EXT = (".jpg", ".jpeg", ".png", ".webp")


def feature_session(path="features_model.onnx"):
    if not os.path.exists(path):
        m = onnx.load(hf_hub_download(HUB, "onnx/model.onnx"))
        last = [n for n in m.graph.node if n.op_type == "Gemm"][-1]
        m.graph.output.append(onnx.helper.make_tensor_value_info(last.input[0], onnx.TensorProto.FLOAT, None))
        onnx.save(m, path)
    want = [p for p in ("CUDAExecutionProvider", "CPUExecutionProvider") if p in ort.get_available_providers()]
    return ort.InferenceSession(path, providers=want)


def items(root):
    for p in sorted(glob.glob(f"{root}/real/**/*", recursive=True)):
        if p.lower().endswith(EXT):
            yield p, 0, "real"
    for p in sorted(glob.glob(f"{root}/fake/*/**/*", recursive=True)):
        if p.lower().endswith(EXT):
            yield p, 1, os.path.relpath(p, f"{root}/fake").split(os.sep)[0]


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("root"); a.add_argument("--out", default="features.npz"); a.add_argument("--batch", type=int, default=8)
    a = a.parse_args()
    todo = list(items(a.root))
    if not todo:
        sys.exit("No photos found. Expected data/real/ and data/fake/<generator>/")
    part = a.out + ".parts"; os.makedirs(part, exist_ok=True)
    s = feature_session(); name = s.get_inputs()[0].name; t = time.time(); done = 0
    for i in range(0, len(todo), a.batch):
        f = f"{part}/{i:07d}.npz"
        if os.path.exists(f):
            continue
        ims, y, g, path = [], [], [], []
        for p, lab, gen in todo[i:i + a.batch]:
            try:
                ims.append(same_format(load(p))); y.append(lab); g.append(gen); path.append(p)
            except Exception as e:
                print("skipped", p, type(e).__name__)
        if not ims:
            continue
        out = {}
        for v, fn in (("orig", lambda x: x), ("light", light), ("heavy", heavy)):
            z, h = s.run(None, {name: np.stack([prep(fn(x)) for x in ims])})
            out["Z" + v] = z.reshape(-1); out["F" + v] = h.reshape(len(ims), -1)
        np.savez(f, y=y, g=g, path=path, **out); done += len(ims)
        if done and i // a.batch % 20 == 0:
            print(f"{i + len(ims)}/{len(todo)}  {(time.time() - t) / done:.2f} s per photo", flush=True)
    parts = [np.load(p) for p in sorted(glob.glob(part + "/*.npz"))]
    np.savez(a.out, **{k: np.concatenate([q[k] for q in parts]) for k in parts[0].files})
    print("saved", a.out, sum(len(q["y"]) for q in parts), "photos")
