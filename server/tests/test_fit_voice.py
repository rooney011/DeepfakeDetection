"""Fitting the voice mapping, on made-up raw scores. The real model is never loaded here."""
import math

import numpy as np
import pytest

from app import thresholds as t
from app.models import ClipError
from scripts.fit_voice import compare_today, fit_voice, load_scores, report, save_scores, score_folder


def scores(rng, centre, n, spread=0.8):
    """Raw p_fake values whose logit is spread around logit(centre)."""
    z = t._logit(centre) + rng.normal(0, spread, n)
    return list(1 / (1 + np.exp(-z)))


@pytest.fixture
def clips():
    rng = np.random.default_rng(1)
    return scores(rng, 0.0002, 30), scores(rng, 0.02, 30)


def test_fit_puts_the_cutoff_between_real_and_fake(clips):
    real, fake = clips
    fit = fit_voice(real, fake)
    assert (fit.n_real, fit.n_fake) == (30, 30)
    assert 0.0002 < fit.cutoff < 0.02
    assert fit.slope > 0
    assert fit.auc > 0.99
    assert fit.accuracy >= 0.95
    assert fit.real_called_fake <= 1 and fit.fake_missed <= 1
    assert fit.loo_accuracy is not None and fit.loo_accuracy >= 0.9


def test_new_constants_give_the_fitted_probability_in_the_server(clips, monkeypatch):
    fit = fit_voice(*clips)
    monkeypatch.setattr(t, "VOICE_CUTOFF", fit.cutoff)
    monkeypatch.setattr(t, "VOICE_SLOPE", fit.slope)
    assert t.voice_probability(fit.cutoff) == pytest.approx(0.5)
    for p in (1e-5, 0.0005, 0.003, 0.05, 0.4):
        assert t.voice_probability(p) == pytest.approx(fit.probability(p))
    assert fit.probability(fit.p_fake_at(0.9)) == pytest.approx(0.9)


def test_recovers_a_known_mapping_from_many_noisy_clips():
    rng = np.random.default_rng(2)
    z = rng.uniform(-10, 0, 4000)
    truth = 1 / (1 + np.exp(-1.5 * (z - t._logit(0.002))))
    labels = rng.random(4000) < truth
    p = 1 / (1 + np.exp(-z))
    fit = fit_voice(p[~labels], p[labels], c=1e6)
    assert fit.slope == pytest.approx(1.5, rel=0.12)
    assert math.log(fit.cutoff / 0.002) == pytest.approx(0, abs=0.2)
    # Many clips: judged in 10 held-out parts, close to the accuracy on the clips used to fit.
    assert fit.loo_accuracy == pytest.approx(fit.accuracy, abs=0.03)


def test_refuses_with_fewer_than_three_clips_of_either_kind(clips):
    real, fake = clips
    with pytest.raises(ValueError, match="at least 3 real and 3 fake"):
        fit_voice(real[:2], fake)
    with pytest.raises(ValueError, match="at least 3 real and 3 fake"):
        fit_voice(real, fake[:2])


def test_refuses_when_every_clip_has_the_same_score():
    with pytest.raises(ValueError, match="same score"):
        fit_voice([0.001] * 4, [0.001] * 4)


def test_warns_when_real_and_fake_score_alike():
    rng = np.random.default_rng(3)
    fit = fit_voice(scores(rng, 0.001, 40, 1.5), scores(rng, 0.001, 40, 1.5))
    assert fit.auc < 0.8
    assert any(w.startswith(("Weak separation", "Fake clips did not score higher")) for w in fit.warnings)


def test_says_plainly_when_clips_are_few_and_do_not_overlap():
    fit = fit_voice([0.0001, 0.0002, 0.0003], [0.01, 0.02, 0.03])
    assert any("do not overlap" in w for w in fit.warnings)
    assert any(w.startswith("Few clips") for w in fit.warnings)


def test_report_lines_paste_as_python(clips):
    fit = fit_voice(*clips)
    text = report(fit)
    pasted = {}
    exec("\n".join(line for line in text.splitlines() if line.startswith("VOICE_")), {}, pasted)
    assert pasted["VOICE_CUTOFF"] == pytest.approx(fit.cutoff, rel=1e-3)
    assert pasted["VOICE_SLOPE"] == pytest.approx(fit.slope, abs=1e-3)
    assert pasted["VOICE_FITTED"] is True  # once fitted, voice results stop being marked "sample"
    # Weak from probability 0.6 and strong from 0.9, both above the 0.5 cut-off.
    assert pasted["VOICE_CUTOFF"] < pasted["VOICE_NONE_BELOW"] < pasted["VOICE_STRONG_FROM"]
    assert "real clips called fake" in text
    assert compare_today(*clips).startswith(f"At today's cut-off {t.VOICE_CUTOFF}:")


def test_scoring_reads_each_clip_skips_bad_ones_and_writes_nothing(tmp_path):
    (tmp_path / "a.wav").write_bytes(b"clip a")
    (tmp_path / "sub").mkdir()
    (tmp_path / "sub" / "b.m4a").write_bytes(b"clip b")
    (tmp_path / "short.wav").write_bytes(b"too short")
    (tmp_path / "notes.txt").write_text("not audio")
    before = sorted(p.name for p in tmp_path.rglob("*"))

    class StandIn:
        def __init__(self):
            self.seen = []

        def p_fake(self, data):
            self.seen.append(data)
            if data == b"too short":
                raise ClipError("This clip is 1.0 s long.")
            return {b"clip a": 0.001, b"clip b": 0.2}[data], 4.0

    model = StandIn()
    found, skipped = score_folder(model, tmp_path, say=lambda _: None)
    assert found == {"a.wav": 0.001, "sub/b.m4a": 0.2}
    assert skipped == [("short.wav", "This clip is 1.0 s long.")]
    assert b"not audio" not in model.seen
    assert sorted(p.name for p in tmp_path.rglob("*")) == before


def test_scores_round_trip_through_csv(tmp_path):
    real, fake = {"r1.wav": 0.00012345678}, {"gen/f1.wav": 0.25}
    save_scores(tmp_path / "s.csv", real, fake)
    assert load_scores(tmp_path / "s.csv") == (real, fake)
