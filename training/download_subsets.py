"""Download practical subsets of the public datasets into data/ for tuning & calibration.

Usage:
    .\.venv-train\Scripts\python.exe training\download_subsets.py
"""
import argparse
import tarfile
import zipfile
from pathlib import Path

from datasets import Audio, load_dataset
from huggingface_hub import hf_hub_download

REPO_ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = REPO_ROOT / "data"


def download_defactify(real_target: int = 2850, per_gen_target: int = 570) -> None:
    real_dir = DATA_DIR / "real"
    real_dir.mkdir(parents=True, exist_ok=True)
    existing_real = len(list(real_dir.glob("defactify_*.jpg")))

    gen_dirs = {g: DATA_DIR / "fake" / f"defactify_gen{g}" for g in range(1, 6)}
    existing_gen = {}
    for g, d in gen_dirs.items():
        d.mkdir(parents=True, exist_ok=True)
        existing_gen[g] = len(list(d.glob("defactify_*.jpg")))

    if existing_real >= real_target and all(c >= per_gen_target for c in existing_gen.values()):
        print(f"[defactify] Already populated ({existing_real} real, {existing_gen})", flush=True)
        return

    shards = [
        "hf://datasets/Rajarshi-Roy-research/Defactify_Image_Dataset/data/train-00000-of-00007.parquet",
        "hf://datasets/Rajarshi-Roy-research/Defactify_Image_Dataset/data/train-00001-of-00007.parquet",
    ]
    real_count = existing_real
    gen_counts = dict(existing_gen)
    idx = 0

    for shard in shards:
        ds = load_dataset("parquet", data_files=shard, split="train", streaming=True)
        for row in ds:
            label_a = int(row["Label_A"])
            label_b = int(row["Label_B"])
            img = row["Image"]

            if label_a == 0:
                if real_count < real_target:
                    out_path = real_dir / f"defactify_{idx:06d}.jpg"
                    if not out_path.exists():
                        img.convert("RGB").save(out_path, "JPEG", quality=95)
                    real_count += 1
            elif label_b in gen_counts and gen_counts[label_b] < per_gen_target:
                out_path = gen_dirs[label_b] / f"defactify_{idx:06d}.jpg"
                if not out_path.exists():
                    img.convert("RGB").save(out_path, "JPEG", quality=95)
                gen_counts[label_b] += 1

            idx += 1
            if idx % 500 == 0:
                print(f"[defactify] real={real_count}/{real_target} fake={gen_counts}", flush=True)

            if real_count >= real_target and all(c >= per_gen_target for c in gen_counts.values()):
                print(f"[defactify] Done: {real_count} real, {gen_counts}", flush=True)
                return

    print(f"[defactify] Finished available shards: {real_count} real, {gen_counts}", flush=True)


def download_fleurs(clips_per_lang: int = 100) -> None:
    for lang in ("te_in", "hi_in", "en_us"):
        out_dir = DATA_DIR / "voice" / "real" / lang
        out_dir.mkdir(parents=True, exist_ok=True)
        existing = list(out_dir.glob("*.wav"))
        if len(existing) >= clips_per_lang:
            print(f"[fleurs:{lang}] Already has {len(existing)} clips.", flush=True)
            continue

        tar_path = hf_hub_download(
            repo_id="google/fleurs",
            filename=f"data/{lang}/audio/test.tar.gz",
            repo_type="dataset",
        )
        saved = len(existing)
        with tarfile.open(tar_path, "r:gz") as tf:
            for member in tf:
                if not member.isfile() or not member.name.lower().endswith(".wav"):
                    continue
                fname = Path(member.name).name
                dest = out_dir / fname
                if not dest.exists():
                    src = tf.extractfile(member)
                    if src is not None:
                        dest.write_bytes(src.read())
                        saved += 1
                if saved >= clips_per_lang:
                    break
        print(f"[fleurs:{lang}] Saved {saved} clips to {out_dir}", flush=True)


def download_indicsynth(clips_per_lang: int = 100) -> None:
    shards = {
        "te": "hf://datasets/vdivyasharma/IndicSynth/Telugu/train-00000-of-00129.parquet",
        "hi": "hf://datasets/vdivyasharma/IndicSynth/Hindi/train-00000-of-00107.parquet",
    }
    for lang, url in shards.items():
        out_dir = DATA_DIR / "voice" / "fake" / lang
        out_dir.mkdir(parents=True, exist_ok=True)
        existing = list(out_dir.glob("*.wav"))
        if len(existing) >= clips_per_lang:
            print(f"[indicsynth:{lang}] Already has {len(existing)} clips.", flush=True)
            continue

        ds = load_dataset("parquet", data_files=url, split="train", streaming=True)
        ds = ds.cast_column("audio", Audio(decode=False))
        saved = 0
        for i, row in enumerate(ds):
            audio = row["audio"]
            raw = audio.get("bytes")
            if not raw:
                continue
            gen = str(row.get("Generative Model") or "unknown").replace(" ", "_")
            dest = out_dir / f"indicsynth_{lang}_{i:04d}_{gen}.wav"
            dest.write_bytes(raw)
            saved += 1
            if saved >= clips_per_lang:
                break
        print(f"[indicsynth:{lang}] Saved {saved} clips to {out_dir}", flush=True)


def download_deepfakeface(per_split_limit: int = 2000) -> None:
    targets = [
        ("wiki.zip", DATA_DIR / "faceswap" / "real"),
        ("insight.zip", DATA_DIR / "faceswap" / "fake" / "insight"),
    ]
    for zip_name, out_dir in targets:
        out_dir.mkdir(parents=True, exist_ok=True)
        existing = list(out_dir.glob("*.jpg")) + list(out_dir.glob("*.png"))
        if len(existing) >= per_split_limit:
            print(f"[deepfakeface:{zip_name}] Already has {len(existing)} images.", flush=True)
            continue

        zip_path = hf_hub_download(
            repo_id="OpenRL/DeepFakeFace",
            filename=zip_name,
            repo_type="dataset",
        )
        saved = len(existing)
        with zipfile.ZipFile(zip_path, "r") as zf:
            for member in zf.infolist():
                if member.is_dir():
                    continue
                lower = member.filename.lower()
                if not (lower.endswith(".jpg") or lower.endswith(".jpeg") or lower.endswith(".png")):
                    continue
                dest = out_dir / f"{Path(zip_name).stem}_{saved:05d}{Path(member.filename).suffix.lower()}"
                if not dest.exists():
                    dest.write_bytes(zf.read(member))
                    saved += 1
                if saved >= per_split_limit:
                    break
        print(f"[deepfakeface:{zip_name}] Extracted {saved} images to {out_dir}", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--defactify-real", type=int, default=2850)
    parser.add_argument("--defactify-per-gen", type=int, default=570)
    parser.add_argument("--voice-clips", type=int, default=100)
    parser.add_argument("--faceswap-limit", type=int, default=2000)
    args = parser.parse_args()

    download_defactify(args.defactify_real, args.defactify_per_gen)
    download_fleurs(args.voice_clips)
    download_indicsynth(args.voice_clips)
    download_deepfakeface(args.faceswap_limit)
    print("All dataset subsets downloaded into data/", flush=True)
