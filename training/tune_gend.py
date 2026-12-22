"""Retrain and calibrate GenD's linear head on DeepFakeFace + team real/swapped videos.

Usage:
    .\.venv-train\Scripts\python.exe training\tune_gend.py
"""
import importlib.util
import json
from pathlib import Path
from typing import List, Tuple

import cv2
import mediapipe as mp
import numpy as np
import torch
import torch.nn.functional as F
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision as mp_vision
from PIL import Image
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

REPO_ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = REPO_ROOT / "data" / "faceswap"
MODELS_DIR = REPO_ROOT / "models"
GEND_MODELING_PATH = (
    REPO_ROOT / "server" / "vendor" / "gend" / "src" / "hf" / "modeling_gend.py"
)
LANDMARKER_PATH = (
    REPO_ROOT / "web" / "public" / "mediapipe" / "models" / "face_landmarker.task"
)


def load_gend_class():
    spec = importlib.util.spec_from_file_location("vendored_modeling_gend", GEND_MODELING_PATH)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.GenD


def align_face_256(img_bgr: np.ndarray, landmarks_5: np.ndarray, scale: float = 1.3) -> np.ndarray:
    target_size = (256, 256)
    dst = np.array(
        [[0.34, 0.46], [0.66, 0.46], [0.50, 0.64], [0.37, 0.82], [0.63, 0.82]],
        dtype=np.float32,
    )
    dst[:, 0] *= target_size[0]
    dst[:, 1] *= target_size[1]
    margin_rate = scale - 1.0
    x_margin = target_size[0] * margin_rate / 2.0
    y_margin = target_size[1] * margin_rate / 2.0
    dst[:, 0] = (dst[:, 0] + x_margin) * (target_size[0] / (target_size[0] + 2.0 * x_margin))
    dst[:, 1] = (dst[:, 1] + y_margin) * (target_size[1] / (target_size[1] + 2.0 * y_margin))
    M = cv2.estimateAffinePartial2D(landmarks_5.astype(np.float32), dst, method=cv2.LMEDS)[0]
    return cv2.warpAffine(img_bgr, M, target_size, flags=cv2.INTER_LINEAR)


def extract_team_video_frames(max_frames_per_video: int = 45) -> Tuple[List[Tuple[np.ndarray, int, str]], List[Tuple[np.ndarray, int, str]]]:
    """Returns (pavan_items, aneesh_items) as lists of (bgr_frame, label, group)."""
    pavan_items: List[Tuple[np.ndarray, int, str]] = []
    aneesh_items: List[Tuple[np.ndarray, int, str]] = []

    for label_name, label_val in (("real", 0), ("fake", 1)):
        team_dir = DATA_DIR / label_name / "team"
        if not team_dir.exists():
            continue
        for person_dir in sorted(p for p in team_dir.iterdir() if p.is_dir()):
            person = person_dir.name.lower()
            for vid_path in sorted(person_dir.glob("*.mp4")):
                cap = cv2.VideoCapture(str(vid_path))
                if not cap.isOpened():
                    continue
                total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
                if total <= 0:
                    cap.release()
                    continue
                indices = np.linspace(0, total - 1, min(max_frames_per_video, total), dtype=int)
                for idx in indices:
                    cap.set(cv2.CAP_PROP_POS_FRAMES, int(idx))
                    ok, frame = cap.read()
                    if not ok or frame is None:
                        continue
                    item = (frame, label_val, f"team_{person}")
                    if person == "aneesh":
                        aneesh_items.append(item)
                    else:
                        pavan_items.append(item)
                cap.release()
    return pavan_items, aneesh_items


def detect_largest_aligned_face(
    img_bgr: np.ndarray, landmarker: mp_vision.FaceLandmarker
) -> Image.Image | None:
    h, w = img_bgr.shape[:2]
    if h == 0 or w == 0:
        return None
    rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
    mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
    detected = landmarker.detect(mp_img)
    if not detected.face_landmarks:
        return None

    best_lm = max(
        detected.face_landmarks,
        key=lambda lms: (max(p.x for p in lms) - min(p.x for p in lms))
        * (max(p.y for p in lms) - min(p.y for p in lms)),
    )
    if len(best_lm) < 292:
        return None

    left_eye = [(best_lm[33].x + best_lm[133].x) * 0.5 * w, (best_lm[33].y + best_lm[133].y) * 0.5 * h]
    right_eye = [(best_lm[362].x + best_lm[263].x) * 0.5 * w, (best_lm[362].y + best_lm[263].y) * 0.5 * h]
    nose = [best_lm[1].x * w, best_lm[1].y * h]
    left_mouth = [best_lm[61].x * w, best_lm[61].y * h]
    right_mouth = [best_lm[291].x * w, best_lm[291].y * h]
    pts5 = np.array([left_eye, right_eye, nose, left_mouth, right_mouth], dtype=np.float32)

    aligned_bgr = align_face_256(img_bgr, pts5, scale=1.3)
    return Image.fromarray(cv2.cvtColor(aligned_bgr, cv2.COLOR_BGR2RGB))


def extract_features(
    faces: List[Image.Image], gend, device: str, batch_size: int = 16
) -> Tuple[np.ndarray, np.ndarray]:
    feats_list = []
    raw_p_list = []
    normalize_inputs = bool(getattr(gend.model, "normalize_inputs", False))

    with torch.no_grad():
        for i in range(0, len(faces), batch_size):
            batch_imgs = faces[i : i + batch_size]
            x = torch.stack([gend.feature_extractor.preprocess(im) for im in batch_imgs]).to(device)
            f = gend.feature_extractor(x)
            logits = gend.model(f)
            raw_p = logits.softmax(-1)[:, 1].cpu().numpy()
            if normalize_inputs:
                f = F.normalize(f, p=2, dim=1)
            feats_list.append(f.cpu().numpy())
            raw_p_list.append(raw_p)

    return np.vstack(feats_list), np.concatenate(raw_p_list)


def eval_metrics(p: np.ndarray, y: np.ndarray) -> dict:
    return {
        "count": int(len(y)),
        "correct": float(np.mean((p >= 0.5) == y)),
        "fakes_caught": float(np.mean(p[y == 1] >= 0.5)) if (y == 1).any() else None,
        "real_called_fake": float(np.mean(p[y == 0] >= 0.5)) if (y == 0).any() else None,
    }


def main() -> None:
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"[tune_gend] Using device: {device}", flush=True)

    GenD = load_gend_class()
    gend = GenD.from_pretrained("yermandy/GenD_CLIP_L_14").eval().to(device)

    opts = mp_vision.FaceLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(LANDMARKER_PATH)),
        num_faces=1,
    )
    landmarker = mp_vision.FaceLandmarker.create_from_options(opts)

    try:
        public_real_paths = sorted((DATA_DIR / "real").glob("*.jpg"))[:800]
        public_fake_paths = sorted((DATA_DIR / "fake" / "insight").glob("*.jpg"))[:800]

        public_faces, public_y, public_raw = [], [], []
        tmp_faces, tmp_y = [], []
        for p in public_real_paths:
            img = cv2.imread(str(p))
            if img is None:
                continue
            face = detect_largest_aligned_face(img, landmarker)
            if face is not None:
                tmp_faces.append(face)
                tmp_y.append(0)
        for p in public_fake_paths:
            img = cv2.imread(str(p))
            if img is None:
                continue
            face = detect_largest_aligned_face(img, landmarker)
            if face is not None:
                tmp_faces.append(face)
                tmp_y.append(1)

        print(f"[tune_gend] Aligned public faces: {len(tmp_faces)}", flush=True)
        pub_F, pub_raw_p = extract_features(tmp_faces, gend, device)
        pub_y = np.array(tmp_y, dtype=np.int64)

        pavan_items, aneesh_items = extract_team_video_frames(max_frames_per_video=45)

        def align_items(items):
            faces, ys = [], []
            for bgr, lab, _grp in items:
                face = detect_largest_aligned_face(bgr, landmarker)
                if face is not None:
                    faces.append(face)
                    ys.append(lab)
            if not faces:
                return np.zeros((0, pub_F.shape[1]), dtype=np.float32), np.zeros((0,), dtype=np.int64), np.zeros((0,), dtype=np.float32)
            F_mat, raw_p = extract_features(faces, gend, device)
            return F_mat, np.array(ys, dtype=np.int64), raw_p

        pav_F, pav_y, pav_raw_p = align_items(pavan_items)
        ane_F, ane_y, ane_raw_p = align_items(aneesh_items)
        print(f"[tune_gend] Aligned team faces: pavan={len(pav_y)}, aneesh={len(ane_y)}", flush=True)
    finally:
        landmarker.close()

    rng = np.random.default_rng(7)
    perm = rng.permutation(len(pub_y))
    n_pub = len(perm)
    pub_tr, pub_cal, pub_te = perm[: n_pub // 2], perm[n_pub // 2 : int(0.7 * n_pub)], perm[int(0.7 * n_pub) :]

    # Split pavan temporally per class (first 50% train, next 20% cal, last 30% unseen test).
    pav_tr_idx, pav_cal_idx, pav_te_idx = [], [], []
    for cls in (0, 1):
        idxs = np.where(pav_y == cls)[0]
        m = len(idxs)
        pav_tr_idx.extend(idxs[: m // 2])
        pav_cal_idx.extend(idxs[m // 2 : int(0.7 * m)])
        pav_te_idx.extend(idxs[int(0.7 * m) :])

    X_tr = np.vstack([pub_F[pub_tr], pav_F[pav_tr_idx]])
    y_tr = np.concatenate([pub_y[pub_tr], pav_y[pav_tr_idx]])

    X_cal = np.vstack([pub_F[pub_cal], pav_F[pav_cal_idx]])
    y_cal = np.concatenate([pub_y[pub_cal], pav_y[pav_cal_idx]])

    sc = StandardScaler().fit(X_tr)
    clf = LogisticRegression(C=0.05, max_iter=3000, class_weight="balanced").fit(sc.transform(X_tr), y_tr)
    w = clf.coef_[0] / sc.scale_
    b = float(clf.intercept_[0] - (sc.mean_ * w).sum())

    cal_scores = X_cal @ w + b
    cal = LogisticRegression().fit(cal_scores[:, None], y_cal)
    w_cal = (w * float(cal.coef_[0, 0])).astype(np.float32)
    b_cal = float(b * float(cal.coef_[0, 0]) + float(cal.intercept_[0]))

    def predict_p(X: np.ndarray) -> np.ndarray:
        z = X @ w_cal + b_cal
        return 1.0 / (1.0 + np.exp(-np.clip(z, -30, 30)))

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    torch.save(
        {
            "weight": torch.from_numpy(w_cal),
            "bias": float(b_cal),
            "normalize_inputs": bool(getattr(gend.model, "normalize_inputs", False)),
        },
        MODELS_DIR / "gend_calibrated.pt",
    )

    report = {
        "public_unseen": {
            "raw_gend": eval_metrics(pub_raw_p[pub_te], pub_y[pub_te]),
            "after_tuning": eval_metrics(predict_p(pub_F[pub_te]), pub_y[pub_te]),
        },
        "team_pavan_unseen": {
            "raw_gend": eval_metrics(pav_raw_p[pav_te_idx], pav_y[pav_te_idx]),
            "after_tuning": eval_metrics(predict_p(pav_F[pav_te_idx]), pav_y[pav_te_idx]),
        },
        "team_aneesh_unseen_fakes": {
            "raw_gend": eval_metrics(ane_raw_p, ane_y) if len(ane_y) else None,
            "after_tuning": eval_metrics(predict_p(ane_F), ane_y) if len(ane_y) else None,
        },
    }
    (MODELS_DIR / "gend_results.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2), flush=True)


if __name__ == "__main__":
    main()
