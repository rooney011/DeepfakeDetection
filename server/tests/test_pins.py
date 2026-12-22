"""The model code and weights are pinned, so an upstream change cannot alter or break the server."""
import subprocess
import sys
import types
from pathlib import Path

import pytest

import app.models as models
from app import thresholds as t

SERVER = Path(__file__).resolve().parents[1]


def fake_vendor(root: Path, name: str, files: dict[str, str]) -> None:
    for relative, text in files.items():
        path = root / name / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)


def test_voice_weights_load_at_the_pinned_revision(tmp_path, monkeypatch):
    fake_vendor(tmp_path, "voice", {"src/__init__.py": "", "src/inference.py": (
        "import os\n"
        "seen = []\n"
        "def load_settings(): return {}\n"
        "def load_detector(settings): seen.append(os.environ.get('MODEL_REVISION')); return 'model'\n"
    )})
    monkeypatch.setattr(models, "VENDOR", tmp_path)
    monkeypatch.setenv("MODEL_REVISION", "main")  # left over in a shell: the pin still wins
    voice = models.VoiceModel()
    with voice.vendor.active():
        from src.inference import seen
    assert seen == [t.VOICE_WEIGHTS_REVISION]


def test_face_weights_load_at_the_pinned_revision(tmp_path, monkeypatch):
    fake_vendor(tmp_path, "gend", {"src/__init__.py": "", "src/hf/__init__.py": "", "src/hf/modeling_gend.py": (
        "seen = []\n"
        "class GenD:\n"
        "    @classmethod\n"
        "    def from_pretrained(cls, repo, **kwargs):\n"
        "        seen.append((repo, kwargs))\n"
        "        return cls()\n"
        "    def eval(self): return self\n"
    )})
    monkeypatch.setattr(models, "VENDOR", tmp_path)
    monkeypatch.setitem(sys.modules, "torch", types.ModuleType("torch"))  # not needed to check the revision
    monkeypatch.setattr(models.FaceModel, "start_landmarker", lambda self: None)
    face = models.FaceModel()
    with face.vendor.active():
        from src.hf.modeling_gend import seen
    assert seen == [("yermandy/GenD_CLIP_L_14", {"revision": t.FACE_WEIGHTS_REVISION})]


@pytest.mark.parametrize("folder, pin", [("voice", t.VOICE_CODE_COMMIT), ("gend", t.FACE_CODE_COMMIT)])
def test_model_code_on_this_machine_is_at_the_pinned_commit(folder, pin):
    repo = SERVER / "vendor" / folder
    if not (repo / ".git").exists():
        pytest.skip("model code not set up (bash server/setup.sh)")
    head = subprocess.run(["git", "-C", str(repo), "rev-parse", "HEAD"], capture_output=True, text=True, check=True).stdout.strip()
    assert head == pin


def test_setup_reads_every_pin_from_thresholds():
    setup = (SERVER / "setup.sh").read_text()
    for name in ("VOICE_CODE_COMMIT", "FACE_CODE_COMMIT", "VOICE_WEIGHTS_REVISION", "FACE_WEIGHTS_REVISION"):
        assert f"$(pin {name})" in setup
        assert len(getattr(t, name)) == 40 and int(getattr(t, name), 16) >= 0
    assert "git clone" not in setup, "a plain clone takes whatever upstream has today"
    assert setup.count("revision=") == 2


def test_requirements_include_a_websocket_library():
    requirements = (SERVER / "requirements.txt").read_text().split()
    assert "uvicorn[standard]" in requirements  # plain uvicorn answers 404 to every /room upgrade


def test_run_script_stops_within_its_own_wait():
    run = (SERVER / "run.sh").read_text()
    assert "--timeout-graceful-shutdown 5" in run  # run.sh forces a kill after 10 s; this ends cleanly before
