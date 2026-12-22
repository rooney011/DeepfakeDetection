"""Check what was said: the words in a video or voice note, and whether web sources support its checkable claims.

Gemini writes down what was said, picks the claims and reads the web (Google Search grounding). This is the one
place an AI model reads the evidence (a team exception to CLAUDE.md rule 8 for this feature only), so:
- the result says it was read by AI, and it is never merged with the fake result;
- every link comes from the grounding metadata of the response, never from the model's own text;
- fixed rules (claim_answer) decide each answer from the model's verdict and how many different sites it used.

Nothing here logs the transcript, the claims, file names or the key. The key goes in the x-goog-api-key header.
Request shapes checked on 23 Dec 2026 against aistudio.google.com/api-reference/generate-content
(POST /v1beta/models/{model}:generateContent, parts[].inlineData{mimeType,data}, tools[].googleSearch,
candidates[].groundingMetadata.groundingChunks[].web{uri,title}) and aistudio.google.com/docs/audio (audio/wav).
"""
from __future__ import annotations

import base64
import datetime as dt
import io
import json
import os
import re
import subprocess
import tempfile
import threading
import wave
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlparse

from fastapi import HTTPException

from . import thresholds as t

API = "https://generativelanguage.googleapis.com/v1beta"
ENV_FILE = Path(__file__).resolve().parents[1] / ".env"
FALLBACK_MODEL = "gemini-flash-latest"
NOT_SET_UP = "The check of what was said is not set up on this server."
DID_NOT_FINISH = "The check did not finish. Please try again."
NO_SOUND = "This file has no sound to check."
UNREADABLE = "Could not read the sound in this file."
UNCLEAR_WORDS = "We could not make out the words clearly enough to check them. Try a clip with clearer speech."

# The grounding links point to Google's redirect pages, so their host says nothing about the site behind them.
REDIRECT_HOSTS = {"vertexaisearch.cloud.google.com"}
HOSTNAME = re.compile(r"^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$")
LANGUAGE = re.compile(r"^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$")
VERDICT = re.compile(r"^\W*VERDICT\W*:\s*\W*(SUPPORTED|CONTRADICTED|UNCLEAR)\b", re.IGNORECASE | re.MULTILINE)
REASON = re.compile(r"^\W*REASON\W*:\s*(.+)$", re.IGNORECASE | re.MULTILINE)
# Words an answer must never carry (CLAUDE.md rule 2). If the model's reason uses one, a fixed sentence replaces it.
BANNED = re.compile(r"\b(true|truth|false|real|fake|lie|lies|lying|liar|genuine|honest)\b", re.IGNORECASE)

REASONS = {
    "supported": "Several sources on the web agree with this claim.",
    "contradicted": "Several sources on the web say something different.",
    "unclear": "The sources found did not clearly agree or disagree with this claim.",
    "few_sites": f"Fewer than {t.CLAIM_MIN_SITES} different websites were found, so this cannot be confirmed either way.",
    "unreadable": "The web check gave an answer we could not read.",
    "failed": "The web check for this claim did not finish.",
}

LISTEN_PROMPT = """You will hear a recording. Write down exactly what is said, in the language spoken
(most likely Telugu, Hindi, Tamil or English, often mixed with English words). Do not translate and do not guess:
write only words you can clearly hear.
Then pick at most {n} claims from it that a web search could check against public facts: statements about
public events, public people, organisations, places, numbers, dates, laws or science.
These are NOT claims: opinions, greetings, feelings, promises, requests, questions, jokes, advice, and anything
about private people or private matters (the speaker's own family, money, health or plans).
If nothing is said, give an empty transcript and no claims. If nothing can be checked, give no claims.

Answer with one JSON object only, in this form:
{{"language": "<ISO 639-1 code of the main language spoken, for example te, hi, ta or en>",
  "transcript": "<every word said, in the original language and script>",
  "claims": [{{"claim": "<the claim as one short, self-contained English sentence>",
              "said": "<the exact words from the transcript that make this claim>"}}]}}"""

CHECK_PROMPT = """Today is {today}. Use Google Search to find out whether reliable public sources support or
contradict this claim:

"{claim}"

Reply in exactly two lines and nothing else:
VERDICT: SUPPORTED or CONTRADICTED or UNCLEAR
REASON: one or two short sentences in simple English saying what the sources report.
Say UNCLEAR when the sources disagree, are about something else, or you found too little.
In the reason, do not use the words true, false, real, fake, lying or genuine."""


# --- Fixed rules ------------------------------------------------------------------------------------------------


def claim_answer(verdict: str | None, sites: int, reason: str | None = None) -> tuple[str, str]:
    """The answer for one claim and its reason. verdict is the model's word (SUPPORTED, CONTRADICTED, UNCLEAR), or
    None when its reply could not be read or the call failed ("failed" for that). sites: different websites in the
    grounding metadata. Only these rules decide; the model's reason is kept only for a decided answer."""
    if verdict == "failed":
        return "cannot_confirm", REASONS["failed"]
    if verdict is None:
        return "cannot_confirm", REASONS["unreadable"]
    if verdict == "UNCLEAR":
        return "cannot_confirm", REASONS["unclear"]
    if verdict not in ("SUPPORTED", "CONTRADICTED"):
        return "cannot_confirm", REASONS["unreadable"]
    if sites < t.CLAIM_MIN_SITES:
        return "cannot_confirm", REASONS["few_sites"]
    answer = "supported" if verdict == "SUPPORTED" else "contradicted"
    return answer, clean_reason(reason) or REASONS[answer]


def clean_reason(reason: str | None) -> str | None:
    if not reason:
        return None
    reason = " ".join(reason.split())
    if not reason or BANNED.search(reason) or "http" in reason.lower():
        return None
    return reason if len(reason) <= t.CLAIM_REASON_CHARS else reason[: t.CLAIM_REASON_CHARS - 1].rstrip() + "…"


def parse_verdict(text: str) -> tuple[str | None, str | None]:
    """VERDICT and REASON from the model's two lines. (None, None) when there is no readable verdict."""
    found = VERDICT.search(text or "")
    if not found:
        return None, None
    reason = REASON.search(text)
    return found.group(1).upper(), reason.group(1).strip() if reason else None


def site_of(web: dict) -> str | None:
    """The website a grounding chunk comes from: its domain or title when that is a host name (the API gives the
    site's domain as the title), else the link's own host unless that is Google's redirect."""
    for candidate in (web.get("domain"), web.get("title")):
        host = _host(candidate)
        if host:
            return host
    return _host(urlparse(str(web.get("uri") or "")).hostname, skip_redirect=True)


def _host(value, skip_redirect: bool = False) -> str | None:
    if not isinstance(value, str):
        return None
    host = value.strip().lower().rstrip(".")
    if host.startswith("www."):
        host = host[4:]
    if not HOSTNAME.match(host) or (skip_redirect and host in REDIRECT_HOSTS):
        return None
    return host


def grounding_sources(response: dict) -> tuple[list[dict], int]:
    """Links only from candidates[0].groundingMetadata.groundingChunks, one per site, at most CLAIM_MAX_SOURCES.
    Returns (sources, number of different sites)."""
    sources: list[dict] = []
    seen: set[str] = set()
    for chunk in _grounding(response).get("groundingChunks") or []:
        web = chunk.get("web") if isinstance(chunk, dict) else None
        if not isinstance(web, dict):
            continue
        url = web.get("uri")
        if not isinstance(url, str) or urlparse(url).scheme not in ("http", "https"):
            continue
        site = site_of(web)
        if not site or site in seen:
            continue
        seen.add(site)
        sources.append({"site": site, "url": url})
    return sources[: t.CLAIM_MAX_SOURCES], len(seen)


def _grounding(response: dict) -> dict:
    candidates = response.get("candidates") or []
    if not candidates or not isinstance(candidates[0], dict):
        return {}
    metadata = candidates[0].get("groundingMetadata")
    return metadata if isinstance(metadata, dict) else {}


def response_text(response: dict) -> str:
    """The model's answer text, without thought parts."""
    candidates = response.get("candidates") or []
    if not candidates or not isinstance(candidates[0], dict):
        return ""
    parts = (candidates[0].get("content") or {}).get("parts") or []
    return "".join(p.get("text", "") for p in parts if isinstance(p, dict) and not p.get("thought"))


def parse_listening(text: str) -> dict:
    """language, transcript and claims from call 1. Raises ValueError when the reply is not the JSON asked for."""
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```[a-zA-Z]*\s*|\s*```$", "", text)
    data = json.loads(text)
    if not isinstance(data, dict):
        raise ValueError("not an object")
    transcript = data.get("transcript")
    transcript = transcript.strip() if isinstance(transcript, str) else ""
    language = data.get("language")
    language = language.strip() if isinstance(language, str) and LANGUAGE.match(language.strip()) else "und"
    claims = []
    for item in data.get("claims") or []:
        if not isinstance(item, dict):
            continue
        claim, said = item.get("claim"), item.get("said")
        claim = " ".join(claim.split()) if isinstance(claim, str) else ""
        if claim:
            claims.append({"text": claim, "said": " ".join(said.split()) if isinstance(said, str) else ""})
    return {"language": language, "transcript": transcript, "claims": claims[: t.CLAIM_MAX_CLAIMS]}


def same_words(a: str, b: str) -> bool:
    """Whether two transcripts of the same sound say the same thing. The model is asked twice, because on unclear
    speech it writes different words each time: then neither version may be shown (CLAUDE.md rule 1)."""
    import difflib

    a, b = (re.sub(r"[\W_]+", "", x.lower()) for x in (a, b))
    if not a or not b:
        return a == b
    return difflib.SequenceMatcher(None, a, b, autojunk=False).ratio() >= t.CLAIM_SAME_WORDS


# --- Sound ------------------------------------------------------------------------------------------------------


def speech_sound(data: bytes) -> bytes:
    """The sound as 16 kHz mono WAV, first CLAIM_AUDIO_SECONDS only, in the private temp folder, deleted on return."""
    from .media import run_ffmpeg

    with tempfile.TemporaryDirectory(prefix="dfd-") as tmp:
        src, wav = Path(tmp) / "media", Path(tmp) / "sound.wav"
        src.write_bytes(data)
        try:
            run_ffmpeg(["-v", "error", "-t", str(t.CLAIM_AUDIO_SECONDS), "-i", str(src),
                        "-vn", "-ac", "1", "-ar", "16000", "-f", "wav", str(wav)], t.FFMPEG_AUDIO_SECONDS)
        except (subprocess.SubprocessError, OSError) as error:
            raise HTTPException(400, UNREADABLE) from error
        sound = wav.read_bytes() if wav.exists() else b""
    if len(sound) <= 44:
        raise HTTPException(400, NO_SOUND)
    try:
        with wave.open(io.BytesIO(sound)) as w:
            seconds = w.getnframes() / w.getframerate()
    except (wave.Error, EOFError, ZeroDivisionError) as error:
        raise HTTPException(400, UNREADABLE) from error
    if seconds < t.CLAIM_MIN_SECONDS:
        raise HTTPException(400, f"This clip is {seconds:.1f} s long. Please upload a clip of at least {t.CLAIM_MIN_SECONDS:g} seconds.")
    return sound


# --- Gemini -----------------------------------------------------------------------------------------------------


@dataclass
class CheckReply:
    """What call 2 gives for one claim: the model's text and the whole response (for its grounding metadata)."""
    text: str
    response: dict = field(default_factory=dict)


def setting(name: str) -> str | None:
    """From the environment, else from server/.env (KEY=VALUE lines). Read on each use, so a key added later counts."""
    value = os.environ.get(name, "").strip()
    if value:
        return value
    try:
        lines = ENV_FILE.read_text(encoding="utf-8").splitlines()
    except OSError:
        return None
    for line in lines:
        key, sep, raw = line.strip().removeprefix("export ").partition("=")
        if sep and key.strip() == name:
            raw = raw.strip().strip('"').strip("'")
            return raw or None
    return None


def rank_models(models: list[dict]) -> list[str]:
    """The general Flash models that support generateContent, newest first: no Lite, image, voice, live or
    embedding variants. A stable name comes before a preview of the same version."""
    ranked = []
    for m in models:
        name = str(m.get("name", "")).removeprefix("models/")
        if "generateContent" not in (m.get("supportedGenerationMethods") or []):
            continue
        found = re.fullmatch(r"gemini-(\d+(?:\.\d+)*)-flash(?:-([a-z0-9-]+))?", name)
        if not found:
            continue
        suffix = found.group(2) or ""
        if re.search(r"lite|image|tts|live|audio|embed|native|thinking|exp|computer|robotics|8b|vision", suffix):
            continue
        ranked.append(((tuple(int(x) for x in found.group(1).split(".")), "preview" not in suffix, -len(suffix)), name))
    return [name for _, name in sorted(ranked, reverse=True)]


def pick_model(models: list[dict]) -> str | None:
    """The newest general Flash model, or None when the list has none."""
    ranked = rank_models(models)
    return ranked[0] if ranked else None


def busy(error: BaseException) -> bool:
    """A failure that another model may not have: the model is overloaded, over its limit, gone, or too slow."""
    import httpx

    if isinstance(error, httpx.HTTPStatusError):
        return error.response.status_code in (404, 429, 500, 502, 503, 504)
    return isinstance(error, httpx.TransportError)  # time-outs and dropped connections


class GeminiReader:
    """The two Gemini calls. Tests replace it with a fake that has the same transcribe() and check()."""

    def __init__(self, key: str, model: str | None = None, transport=None):
        import httpx

        self._client = httpx.Client(
            base_url=API, timeout=t.GEMINI_TIMEOUT_SECONDS, transport=transport,  # transport: for tests only
            headers={"x-goog-api-key": key, "Content-Type": "application/json"},
        )
        self._first = model          # GEMINI_MODEL, tried before the listed ones
        self._models: list[str] = []  # the models to try, best first; the one that last worked is moved to the front
        self._model_lock = threading.Lock()

    def models(self) -> list[str]:
        """The models to try, in order. Asked from the API once; a failed list is asked again next time."""
        with self._model_lock:
            if not self._models:
                try:
                    r = self._client.get("/models", params={"pageSize": 1000})
                    r.raise_for_status()
                    listed = rank_models(r.json().get("models") or [])
                except Exception:  # noqa: BLE001  (a sensible default; the real call then shows whether it works)
                    return [self._first or FALLBACK_MODEL]
                self._models = list(dict.fromkeys(([self._first] if self._first else []) + (listed or [FALLBACK_MODEL])))
            return list(self._models)

    def model(self) -> str:
        return self.models()[0]

    def _generate(self, body: dict) -> dict:
        """One generateContent call. When a model is overloaded, over its limit or too slow, the next one is tried
        (GEMINI_MODEL_TRIES in all), and the model that answered is used first from then on."""
        error: BaseException | None = None
        for name in self.models()[: t.GEMINI_MODEL_TRIES]:
            try:
                r = self._client.post(f"/models/{name}:generateContent", json=body)
                r.raise_for_status()
            except Exception as failed:  # noqa: BLE001
                if not busy(failed):
                    raise
                error = failed
                continue
            with self._model_lock:
                if self._models and self._models[0] != name and name in self._models:
                    self._models.remove(name)
                    self._models.insert(0, name)
            return r.json()
        raise error or RuntimeError("no Gemini model to try")

    def transcribe(self, wav: bytes) -> dict:
        """Call 1: audio inline, no search, JSON out. Returns parse_listening()'s dict; raises on any failure."""
        body = {
            "contents": [{"role": "user", "parts": [
                {"text": LISTEN_PROMPT.format(n=t.CLAIM_MAX_CLAIMS)},
                {"inlineData": {"mimeType": "audio/wav", "data": base64.b64encode(wav).decode("ascii")}},
            ]}],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0},
        }
        return parse_listening(response_text(self._generate(body)))

    def check(self, claim: str) -> CheckReply:
        """Call 2: one claim, with the Google Search tool. Raises on any failure."""
        body = {
            "contents": [{"role": "user", "parts": [{"text": CHECK_PROMPT.format(today=dt.date.today().isoformat(), claim=claim)}]}],
            "tools": [{"googleSearch": {}}],
            "generationConfig": {"temperature": 0},
        }
        response = self._generate(body)
        return CheckReply(response_text(response), response)


_readers: dict[str, GeminiReader] = {}
_readers_lock = threading.Lock()


def reader_from_env() -> GeminiReader | None:
    """One reader per key and model, made on first use. None when no GEMINI_API_KEY is set."""
    key = setting("GEMINI_API_KEY")
    if not key:
        return None
    model = setting("GEMINI_MODEL")
    with _readers_lock:
        cache = f"{key}\n{model or ''}"
        if cache not in _readers:
            _readers.clear()
            _readers[cache] = GeminiReader(key, model)
        return _readers[cache]


def checked_claim(claim: dict, reply: CheckReply | BaseException) -> dict:
    """One claim of the response, decided by claim_answer from call 2's reply (or its failure)."""
    if isinstance(reply, BaseException):
        answer, reason = claim_answer("failed", 0)
        sources: list[dict] = []
    else:
        verdict, said_reason = parse_verdict(reply.text)
        sources, sites = grounding_sources(reply.response)
        answer, reason = claim_answer(verdict, sites, said_reason)
    return {"text": claim["text"], "said": claim["said"], "answer": answer, "reason": reason, "sources": sources}
