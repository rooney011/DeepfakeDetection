"""Step 2 of tuning: retrain the last layer, calibrate, test on unseen photos, write the model files. Takes seconds.

    python tune_photo_model.py features.npz --out ../models

The model gives one number. sigmoid(number) = calibrated chance that the photo is AI-made (at 50/50 odds).
"""
import argparse, json, os
import numpy as np, onnx
from huggingface_hub import hf_hub_download
from onnx import numpy_helper as nh
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from photo_common import HUB, VIEWS


def fit(d, train, cal):
    y = d["y"]
    X = np.vstack([d["F" + v][train] for v in VIEWS])
    sc = StandardScaler().fit(X)
    h = LogisticRegression(C=.01, max_iter=3000).fit(sc.transform(X), np.tile(y[train], 3))
    w = h.coef_[0] / sc.scale_
    b = h.intercept_[0] - (sc.mean_ * w).sum()
    s = np.concatenate([d["F" + v][cal] @ w + b for v in VIEWS])
    c = LogisticRegression().fit(s[:, None], np.tile(y[cal], 3))
    return w * c.coef_[0, 0], b * c.coef_[0, 0] + c.intercept_[0]


def baseline(d, fitset, test, v):
    """The simple rule we compare with: the open model alone, with its best cut-off."""
    y = d["y"]
    c = LogisticRegression().fit(np.concatenate([d["Z" + q][fitset] for q in VIEWS])[:, None], np.tile(y[fitset], 3))
    return float(np.mean((c.predict_proba(d["Z" + v][test][:, None])[:, 1] > .5) == y[test]))


def score(d, w, b, test, v):
    y = d["y"][test]
    p = 1 / (1 + np.exp(-(d["F" + v][test] @ w + b)))
    k = np.argsort(-abs(p - .5))[:int(.75 * len(p))]
    return dict(correct=float(np.mean((p > .5) == y)), fakes_caught=float(np.mean(p[y == 1] > .5)) if (y == 1).any() else None,
                real_called_fake=float(np.mean(p[y == 0] > .5)) if (y == 0).any() else None,
                correct_when_skipping_1_in_4=float(np.mean((p[k] > .5) == y[k])))


def write(w, b, out):
    m = onnx.load(hf_hub_download(HUB, "onnx/model.onnx"))
    n = [n for n in m.graph.node if n.op_type == "Gemm"][-1]
    init = {i.name: i for i in m.graph.initializer}
    W, B = init[n.input[1]], init[n.input[2]]
    W.CopyFrom(nh.from_array(w.astype(np.float32).reshape(nh.to_array(W).shape), W.name))
    B.CopyFrom(nh.from_array(np.array([b], np.float32).reshape(nh.to_array(B).shape), B.name))
    onnx.save(m, f"{out}/photo_model.onnx")
    from onnxruntime.quantization import QuantType, quantize_dynamic
    quantize_dynamic(f"{out}/photo_model.onnx", f"{out}/photo_model_int8.onnx", weight_type=QuantType.QUInt8,
                     op_types_to_quantize=["MatMul", "Gemm"])


if __name__ == "__main__":
    a = argparse.ArgumentParser(); a.add_argument("features"); a.add_argument("--out", default="../models"); a.add_argument("--seed", type=int, default=7)
    a = a.parse_args(); os.makedirs(a.out, exist_ok=True)
    d = {k: v for k, v in np.load(a.features).items()}
    r = np.random.default_rng(a.seed).permutation(len(d["y"])); n = len(r)
    train, cal, test = r[:n // 2], r[n // 2:int(.7 * n)], r[int(.7 * n):]
    w, b = fit(d, train, cal)
    rep = {"photos": n, "tested_on_unseen": len(test), "open_model_alone": {v: baseline(d, r[:int(.7 * n)], test, v) for v in VIEWS},
           "after_tuning": {v: score(d, w, b, test, v) for v in VIEWS}, "generator_left_out": {}}
    g = d["g"].astype(str)
    for q in sorted(set(g[d["y"] == 1])):
        tr = train[g[train] != q]; ca = cal[g[cal] != q]; te = test[(g[test] == q) | (d["y"][test] == 0)]
        w2, b2 = fit(d, tr, ca); rep["generator_left_out"][q] = score(d, w2, b2, te, "orig")
    write(w, b, a.out); json.dump(rep, open(f"{a.out}/photo_results.json", "w"), indent=1); print(json.dumps(rep, indent=1))
