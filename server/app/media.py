"""FFmpeg helpers for the voice and video paths. Every call has a time limit and never reads the server's stdin."""
import re
import subprocess
from pathlib import Path

from . import thresholds as t

_DURATION = re.compile(rb"Duration: (\d+):(\d\d):(\d\d(?:\.\d+)?)")


def ffmpeg_exe() -> str:
    import imageio_ffmpeg

    return imageio_ffmpeg.get_ffmpeg_exe()


def run_ffmpeg(args: list[str], timeout: float, **kwargs) -> subprocess.CompletedProcess:
    """FFmpeg with these arguments. On timeout it is killed and subprocess.TimeoutExpired is raised."""
    kwargs.setdefault("stdout", subprocess.DEVNULL)
    kwargs.setdefault("stderr", subprocess.DEVNULL)
    return subprocess.run([ffmpeg_exe(), "-nostdin", *args], stdin=subprocess.DEVNULL, timeout=timeout, **kwargs)


def header_seconds(path: Path | str) -> float | None:
    """The length the file's header gives, read without decoding it. None if there is none or FFmpeg cannot open it.

    A header can lie, so whoever decodes the file must still cut it at the length they accept.
    """
    try:
        # With no output file FFmpeg prints what it found and exits with an error: that is expected.
        found = run_ffmpeg(["-hide_banner", "-i", str(path)], t.FFMPEG_PROBE_SECONDS, stderr=subprocess.PIPE, check=False)
    except (subprocess.SubprocessError, OSError):
        return None
    match = _DURATION.search(found.stderr)
    if not match:
        return None
    hours, minutes, seconds = match.groups()
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)
