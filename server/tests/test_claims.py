"""Check what was said (/check/claims): consent, set-up, sound, and the fixed rules that decide each claim.

The Gemini reader is replaced by a stand-in, so no test calls the network.
"""
import io
import json
import subprocess
import tempfile
import wave
from pathlib import Path

import httpx
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import claims
from app import media
from app import thresholds as t
from app.claims import CheckReply, claim_answer, grounding_sources, parse_listening, parse_verdict, pick_model
from app.main import create_app

CONSENT = {"consent": "true"}


def wav_tone(seconds: float, rate: int = 16000) -> bytes:
    samples = (np.sin(np.arange(int(seconds * rate)) * 2 * np.pi * 300 / rate) * 8000).astype("<i2")
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(samples.tobytes())
    return buffer.getvalue()


def chunk(uri: str, title: str) -> dict:
    return {"web": {"uri": uri, "title": title}}


def grounded(text: str, *chunks: dict) -> CheckReply:
    return CheckReply(text, {"candidates": [{"content": {"parts": [{"text": text}]},
                                             "groundingMetadata": {"groundingChunks": list(chunks)}}]})


REDIRECT = "https://vertexaisearch.cloud.google.com/grounding-api-redirect/"
TWO_SITES = (chunk(REDIRECT + "a", "thehindu.com"), chunk(REDIRECT + "b", "pib.gov.in"))


class FakeReader:
    def __init__(self, heard=None, replies=None, fail_listen=False):
        self.heard = heard if heard is not None else {"language": "te", "transcript": "", "claims": []}
        self.replies = replies or {}
        self.fail_listen = fail_listen
        self.sounds: list[bytes] = []
        self.checked: list[str] = []

    def transcribe(self, wav):
        self.sounds.append(wav)
        if self.fail_listen:
            raise TimeoutError("took too long")
        return self.heard

    def check(self, claim):
        self.checked.append(claim)
        reply = self.replies[claim]
        if isinstance(reply, Exception):
            raise reply
        return reply


def heard(*claims_said: str, transcript="మాటలు ఇక్కడ") -> dict:
    return {"language": "te", "transcript": transcript, "claims": [{"text": c, "said": f"said: {c}"} for c in claims_said]}


def post(reader, data=b"", form=CONSENT, **app_models):
    app = create_app({"voice": object(), "face": object(), "claims": reader, **app_models})
    return TestClient(app).post("/check/claims", files={"file": ("clip.wav", data or wav_tone(3))}, data=form)


# --- Consent, set-up and sound ----------------------------------------------------------------------------------


@pytest.mark.parametrize("consent", [None, "false", "no", ""])
def test_refuses_without_consent(consent):
    reader = FakeReader()
    r = post(reader, form={} if consent is None else {"consent": consent})
    assert r.status_code == 403 and reader.sounds == []


def test_no_key_means_not_set_up(monkeypatch, tmp_path):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setattr(claims, "ENV_FILE", tmp_path / ".env")
    r = post(None)
    assert r.status_code == 503 and r.json()["detail"] == "The check of what was said is not set up on this server."


def test_the_key_is_read_from_the_env_file(monkeypatch, tmp_path):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    env = tmp_path / ".env"
    env.write_text("# keys\nOTHER=1\nGEMINI_API_KEY='abc123'\nGEMINI_MODEL=gemini-9-flash\n")
    monkeypatch.setattr(claims, "ENV_FILE", env)
    reader = claims.reader_from_env()
    assert reader is not None and reader.model() == "gemini-9-flash"
    assert reader._client.headers["x-goog-api-key"] == "abc123"
    assert "abc123" not in str(reader._client.base_url)


def test_a_large_file_is_refused():
    r = post(FakeReader(), data=b"0" * (t.MAX_UPLOAD_BYTES + 1))
    assert r.status_code == 413


def test_the_sound_sent_is_mono_16_khz_and_cut_at_60_seconds():
    reader = FakeReader()
    r = post(reader, data=wav_tone(75, rate=44100))
    assert r.status_code == 200
    with wave.open(io.BytesIO(reader.sounds[0])) as w:
        assert w.getnchannels() == 1 and w.getframerate() == 16000
        assert w.getnframes() / 16000 == pytest.approx(t.CLAIM_AUDIO_SECONDS, abs=0.1)


def test_short_sound_is_refused_before_gemini():
    reader = FakeReader()
    r = post(reader, data=wav_tone(1))
    assert r.status_code == 400 and "at least 2 seconds" in r.json()["detail"] and reader.sounds == []


def test_a_video_without_sound_is_refused(tmp_path):
    out = tmp_path / "silent.mp4"
    subprocess.run([media.ffmpeg_exe(), "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=gray:s=64x64:r=5:d=3",
                    "-c:v", "mpeg4", str(out)], check=True, timeout=60)
    reader = FakeReader()
    r = post(reader, data=out.read_bytes())
    assert r.status_code == 400 and r.json()["detail"] == "This file has no sound to check." and reader.sounds == []


def test_unreadable_file_is_refused():
    reader = FakeReader()
    r = post(reader, data=b"not a media file at all")
    assert r.status_code == 400 and reader.sounds == []


def test_nothing_is_left_on_disk(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_RUNTIME_DIR", str(tmp_path))
    system_before = set(Path(tempfile.gettempdir()).glob("dfd-*"))
    reader = FakeReader(heard("India has 28 states."), {"India has 28 states.": grounded("VERDICT: SUPPORTED", *TWO_SITES)})
    with TestClient(create_app({"voice": object(), "face": object(), "claims": reader})) as c:
        r = c.post("/check/claims", files={"file": ("clip.wav", wav_tone(3))}, data=CONSENT)
        assert r.status_code == 200
        [run] = [p for p in (tmp_path / "dfd").iterdir() if p.name.startswith("run-")]
        assert [p.name for p in run.iterdir()] == [".lock"]
    assert set(Path(tempfile.gettempdir()).glob("dfd-*")) == system_before


# --- Gemini call 1 ----------------------------------------------------------------------------------------------


def test_gemini_failing_on_call_1_is_a_502():
    r = post(FakeReader(fail_listen=True))
    assert r.status_code == 502 and r.json()["detail"] == "The check did not finish. Please try again."


def test_no_speech():
    reader = FakeReader({"language": "und", "transcript": "", "claims": [{"text": "x", "said": "x"}]})
    body = post(reader).json()
    assert body["note"] == "no_speech" and body["claims"] == [] and reader.checked == []
    assert body["source"] == "real" and body["read_by"] == "ai"


def test_no_claims():
    reader = FakeReader(heard(transcript="Hello, how are you?"))
    body = post(reader).json()
    assert body["note"] == "no_claims" and body["claims"] == [] and body["transcript"] == "Hello, how are you?"


def test_the_response_shape():
    reader = FakeReader(heard("A.", "B."), {
        "A.": grounded("VERDICT: CONTRADICTED\nREASON: The sources say the bridge opened in 2019.", *TWO_SITES),
        "B.": grounded("VERDICT: UNCLEAR\nREASON: Not much found.", TWO_SITES[0]),
    })
    r = post(reader)
    body = r.json()
    assert r.status_code == 200
    assert set(body) == {"source", "read_by", "seconds", "language", "transcript", "note", "claims"}
    assert body["note"] is None and body["language"] == "te" and isinstance(body["seconds"], float)
    a, b = body["claims"]
    assert a == {"text": "A.", "said": "said: A.", "answer": "contradicted",
                 "reason": "The sources say the bridge opened in 2019.",
                 "sources": [{"site": "thehindu.com", "url": REDIRECT + "a"}, {"site": "pib.gov.in", "url": REDIRECT + "b"}]}
    assert b["answer"] == "cannot_confirm" and b["reason"] == claims.REASONS["unclear"]


def test_a_failed_claim_call_only_affects_that_claim():
    reader = FakeReader(heard("A.", "B."), {"A.": TimeoutError("slow"), "B.": grounded("VERDICT: SUPPORTED", *TWO_SITES)})
    a, b = post(reader).json()["claims"]
    assert a["answer"] == "cannot_confirm" and a["reason"] == claims.REASONS["failed"] and a["sources"] == []
    assert b["answer"] == "supported"


def test_parse_listening_keeps_at_most_3_claims_and_reads_fenced_json():
    text = '```json\n{"language": "hi", "transcript": " नमस्ते ", "claims": [' + ",".join(
        f'{{"claim": "Claim {i}.", "said": "words {i}"}}' for i in range(5)) + ', "bad", {"claim": ""}]}\n```'
    got = parse_listening(text)
    assert got["language"] == "hi" and got["transcript"] == "नमस्ते"
    assert [c["text"] for c in got["claims"]] == ["Claim 0.", "Claim 1.", "Claim 2."]


def test_parse_listening_refuses_what_is_not_json():
    with pytest.raises(ValueError):
        parse_listening("Sorry, I cannot help with that.")
    assert parse_listening('{"language": "Telugu!", "transcript": "x"}')["language"] == "und"


# --- Gemini call 2 and the fixed rules --------------------------------------------------------------------------


@pytest.mark.parametrize("verdict, sites, answer", [
    ("SUPPORTED", 2, "supported"),
    ("SUPPORTED", 5, "supported"),
    ("CONTRADICTED", 2, "contradicted"),
    ("SUPPORTED", 1, "cannot_confirm"),
    ("CONTRADICTED", 1, "cannot_confirm"),
    ("CONTRADICTED", 0, "cannot_confirm"),
    ("UNCLEAR", 5, "cannot_confirm"),
    (None, 5, "cannot_confirm"),
    ("failed", 5, "cannot_confirm"),
    ("MAYBE", 5, "cannot_confirm"),
])
def test_every_rule(verdict, sites, answer):
    got, reason = claim_answer(verdict, sites, "The sources agree.")
    assert got == answer and reason
    assert got in ("supported", "contradicted", "cannot_confirm")


def test_reasons_for_cannot_confirm_are_fixed():
    assert claim_answer("SUPPORTED", 1, "Two sources agree.")[1] == claims.REASONS["few_sites"]
    assert claim_answer("UNCLEAR", 3, "x")[1] == claims.REASONS["unclear"]
    assert claim_answer(None, 3)[1] == claims.REASONS["unreadable"]
    assert claim_answer("failed", 0)[1] == claims.REASONS["failed"]


@pytest.mark.parametrize("said", ["This claim is false.", "The video is real.", "He is lying.", "See https://x.org", ""])
def test_a_reason_with_a_forbidden_word_or_a_link_is_replaced(said):
    assert claim_answer("CONTRADICTED", 2, said) == ("contradicted", claims.REASONS["contradicted"])


@pytest.mark.parametrize("text, verdict", [
    ("VERDICT: SUPPORTED\nREASON: ok", "SUPPORTED"),
    ("**Verdict:** contradicted\n**Reason:** no", "CONTRADICTED"),
    ("Some words first.\nVERDICT: UNCLEAR", "UNCLEAR"),
    ("I think it is supported.", None),
    ("", None),
])
def test_parse_verdict(text, verdict):
    assert parse_verdict(text)[0] == verdict


def test_sources_come_only_from_grounding_metadata():
    text = "VERDICT: SUPPORTED\nREASON: See https://made-up.example/page and https://other.example."
    reply = grounded(text, TWO_SITES[0])
    sources, sites = grounding_sources(reply.response)
    assert sources == [{"site": "thehindu.com", "url": REDIRECT + "a"}] and sites == 1
    reader = FakeReader(heard("A."), {"A.": reply})
    [claim] = post(reader).json()["claims"]
    assert "made-up.example" not in str(claim["sources"]) and claim["answer"] == "cannot_confirm"


def test_sources_are_one_per_site_at_most_5_and_only_web_links():
    chunks = [chunk(REDIRECT + "1", "www.bbc.com"), chunk(REDIRECT + "2", "bbc.com"),
              {"web": {"uri": "javascript:alert(1)", "title": "evil.com"}}, {"retrievedContext": {"uri": "x"}},
              {"web": {"uri": REDIRECT + "3", "title": "A page title, not a site"}},
              {"web": {"uri": "https://www.reuters.com/world/x", "title": "Reuters story"}}]
    chunks += [chunk(REDIRECT + f"s{i}", f"site{i}.org") for i in range(6)]
    sources, sites = grounding_sources({"candidates": [{"groundingMetadata": {"groundingChunks": chunks}}]})
    assert [s["site"] for s in sources] == ["bbc.com", "reuters.com", "site0.org", "site1.org", "site2.org"]
    assert sites == 8
    assert grounding_sources({}) == ([], 0)
    assert grounding_sources({"candidates": [{"content": {}}]}) == ([], 0)


def test_two_links_from_one_site_are_not_two_sites():
    reader = FakeReader(heard("A."), {"A.": grounded("VERDICT: SUPPORTED", chunk(REDIRECT + "1", "bbc.com"), chunk(REDIRECT + "2", "www.bbc.com"))})
    [claim] = post(reader).json()["claims"]
    assert claim["answer"] == "cannot_confirm" and claim["reason"] == claims.REASONS["few_sites"]


# --- Model choice -----------------------------------------------------------------------------------------------


def test_picks_the_newest_general_flash_model():
    gen = ["generateContent"]
    models = [
        {"name": "models/gemini-2.5-flash", "supportedGenerationMethods": gen},
        {"name": "models/gemini-3.6-flash", "supportedGenerationMethods": gen},
        {"name": "models/gemini-3.8-flash-preview", "supportedGenerationMethods": gen},
        {"name": "models/gemini-3.8-flash", "supportedGenerationMethods": gen},
        {"name": "models/gemini-3.9-flash-lite", "supportedGenerationMethods": gen},
        {"name": "models/gemini-4-flash-image", "supportedGenerationMethods": gen},
        {"name": "models/gemini-4-flash-preview-tts", "supportedGenerationMethods": gen},
        {"name": "models/gemini-4-flash-live", "supportedGenerationMethods": ["bidiGenerateContent"]},
        {"name": "models/gemini-embedding-001", "supportedGenerationMethods": ["embedContent"]},
        {"name": "models/gemini-3.1-pro-preview", "supportedGenerationMethods": gen},
    ]
    assert pick_model(models) == "gemini-3.8-flash"
    assert pick_model(models[:3]) == "gemini-3.8-flash-preview"
    assert pick_model([]) is None


# --- The real reader, against a stand-in Gemini (no network) -----------------------------------------------------


def test_the_real_reader_sends_the_documented_requests():
    import json

    import httpx

    seen = []

    def gemini(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.method == "GET":
            return httpx.Response(200, json={"models": [
                {"name": "models/gemini-3.8-flash", "supportedGenerationMethods": ["generateContent"]},
                {"name": "models/gemini-3.8-flash-lite", "supportedGenerationMethods": ["generateContent"]}]})
        body = json.loads(request.content)
        if "tools" in body:
            return httpx.Response(200, json={"candidates": [{
                "content": {"parts": [{"text": "thinking...", "thought": True}, {"text": "VERDICT: SUPPORTED\nREASON: Two sites agree."}]},
                "groundingMetadata": {"webSearchQueries": ["q"], "groundingChunks": list(TWO_SITES)}}]})
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": json.dumps(
            {"language": "en", "transcript": "India has 28 states.", "claims": [{"claim": "India has 28 states.", "said": "India has 28 states."}]})}]}}]})

    reader = claims.GeminiReader("secret-key", transport=httpx.MockTransport(gemini))
    got = reader.transcribe(b"RIFF....")
    assert got["claims"] == [{"text": "India has 28 states.", "said": "India has 28 states."}]
    reply = reader.check("India has 28 states.")
    assert claims.checked_claim(got["claims"][0], reply)["answer"] == "supported"

    listing, listen, check = seen
    assert str(listing.url).startswith(claims.API + "/models")
    for request in seen:
        assert request.headers["x-goog-api-key"] == "secret-key" and "secret-key" not in str(request.url)
    assert str(listen.url) == claims.API + "/models/gemini-3.8-flash:generateContent"
    listen_body = json.loads(listen.content)
    audio = listen_body["contents"][0]["parts"][1]["inlineData"]
    assert audio["mimeType"] == "audio/wav" and audio["data"] == "UklGRi4uLi4="
    assert listen_body["generationConfig"]["responseMimeType"] == "application/json" and "tools" not in listen_body
    assert json.loads(check.content)["tools"] == [{"googleSearch": {}}]


def test_the_real_reader_raises_on_an_http_error():
    import httpx

    reader = claims.GeminiReader("k", model="gemini-x-flash", transport=httpx.MockTransport(lambda r: httpx.Response(429, json={})))
    with pytest.raises(httpx.HTTPStatusError):
        reader.transcribe(b"x")
    with pytest.raises(httpx.HTTPStatusError):
        reader.check("x")


def test_a_large_upload_is_refused_before_it_is_read():
    import asyncio

    from tests.test_api import FORM_HEAD, MULTIPART, call_asgi

    reader = FakeReader()
    app = create_app({"voice": object(), "face": object(), "claims": reader})
    big = (FORM_HEAD if i == 0 else b"0" * 1024 * 1024 for i in range(64))
    status, _, _, read = asyncio.run(call_asgi(app, "/check/claims", {**MULTIPART, "content-length": str(40 * 1024 * 1024)}, big))
    assert status == 413 and read == 0 and reader.sounds == []


def _flash_list(*names):
    return {"models": [{"name": f"models/{n}", "supportedGenerationMethods": ["generateContent"]} for n in names]}


def _listening_reply():
    text = json.dumps({"language": "en", "transcript": "Hello.", "claims": []})
    return {"candidates": [{"content": {"parts": [{"text": text}]}}]}


def test_a_busy_model_falls_back_to_the_next_one_and_remembers_it():
    asked = []

    def gemini(request: httpx.Request) -> httpx.Response:
        if request.method == "GET":
            return httpx.Response(200, json=_flash_list("gemini-3.6-flash", "gemini-3.8-flash", "gemini-3.7-flash"))
        name = str(request.url).split("/models/")[1].split(":")[0]
        asked.append(name)
        if name == "gemini-3.8-flash":
            return httpx.Response(503, json={"error": {"status": "UNAVAILABLE"}})
        if name == "gemini-3.7-flash":
            raise httpx.ReadTimeout("too slow", request=request)
        return httpx.Response(200, json=_listening_reply())

    reader = claims.GeminiReader("k", transport=httpx.MockTransport(gemini))
    assert reader.models() == ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash"]  # newest first
    assert reader.transcribe(b"RIFF....")["transcript"] == "Hello."
    assert asked == ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash"]
    assert reader.transcribe(b"RIFF....")["transcript"] == "Hello."
    assert asked[3:] == ["gemini-3.6-flash"]  # the one that answered is asked first from then on


def test_every_model_busy_raises_after_the_allowed_tries(monkeypatch):
    monkeypatch.setattr(t, "GEMINI_MODEL_TRIES", 2)
    asked = []

    def gemini(request: httpx.Request) -> httpx.Response:
        if request.method == "GET":
            return httpx.Response(200, json=_flash_list("gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash"))
        asked.append(str(request.url))
        return httpx.Response(503, json={})

    reader = claims.GeminiReader("k", transport=httpx.MockTransport(gemini))
    with pytest.raises(httpx.HTTPStatusError):
        reader.transcribe(b"RIFF....")
    assert len(asked) == 2


def test_a_refused_request_is_not_sent_to_other_models():
    asked = []

    def gemini(request: httpx.Request) -> httpx.Response:
        if request.method == "GET":
            return httpx.Response(200, json=_flash_list("gemini-3.8-flash", "gemini-3.7-flash"))
        asked.append(str(request.url))
        return httpx.Response(400, json={"error": {"status": "INVALID_ARGUMENT"}})

    reader = claims.GeminiReader("k", transport=httpx.MockTransport(gemini))
    with pytest.raises(httpx.HTTPStatusError):
        reader.transcribe(b"RIFF....")
    assert len(asked) == 1


def test_the_model_from_the_settings_is_tried_first():
    def gemini(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=_flash_list("gemini-3.8-flash", "gemini-3.6-flash"))

    reader = claims.GeminiReader("k", model="gemini-3.6-flash", transport=httpx.MockTransport(gemini))
    assert reader.models() == ["gemini-3.6-flash", "gemini-3.8-flash"]


class TwoVersions(FakeReader):
    """Writes down different words on each listen, as the real model does on unclear speech."""

    def __init__(self, first: str, second: str):
        super().__init__()
        self.versions = [first, second]

    def transcribe(self, wav):
        self.sounds.append(wav)
        text = self.versions[(len(self.sounds) - 1) % 2]
        return {"language": "te", "transcript": text, "claims": [{"text": "India has 28 states.", "said": text}]}


def test_the_sound_is_written_down_twice():
    reader = FakeReader(heard(transcript="hello there"))
    assert post(reader).status_code == 200
    assert len(reader.sounds) == 2


def test_two_different_versions_of_the_words_show_nothing():
    reader = TwoVersions("ఫోన్ ఆన్ అయిందో లేదో చూసుకోమ్మా", "Google Pay కి ఇచ్చెయ్ వాళ్ళకి")
    r = post(reader)
    assert r.status_code == 400 and r.json()["detail"] == claims.UNCLEAR_WORDS
    assert reader.checked == []  # no claim from a guessed transcript reaches the web check


def test_small_differences_between_the_two_versions_are_accepted():
    assert claims.same_words("India has 28 states, he said.", "india has 28 states he said")
    assert claims.same_words("", "")
    assert not claims.same_words("", "hello")
    assert not claims.same_words("the phone fell down", "fifteen thousand rupees were paid")
