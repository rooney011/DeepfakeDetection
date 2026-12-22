"""The server under real uvicorn on a free port, with stand-in models: what Starlette's TestClient cannot show.

TestClient needs no WebSocket library and runs no event loop of its own, so the room and the
"does /health still answer" checks need a real server.
"""
import io
import socket
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import httpx
import numpy as np
import pytest
import uvicorn
from PIL import Image
from websockets.exceptions import InvalidStatus
from websockets.sync.client import connect

import app.main as server
from app.main import PEER_JOINED, create_app


class BlockingVoice:
    """Holds the job lock until released, so every later check has to wait for it."""

    def __init__(self):
        self.started, self.release = threading.Event(), threading.Event()

    def p_fake(self, data):
        self.started.set()
        self.release.wait(30)
        return 0.0005, 4.0


class FakeFace:
    def p_fake(self, rgb):
        return 0.3


@pytest.fixture(scope="module")
def running(tmp_path_factory):
    with pytest.MonkeyPatch.context() as mp:
        mp.setenv("XDG_RUNTIME_DIR", str(tmp_path_factory.mktemp("runtime")))
        voice = BlockingVoice()
        app = create_app({"voice": voice, "face": FakeFace()})
        sock = socket.socket()
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        uv = uvicorn.Server(uvicorn.Config(app, log_level="warning", ws="auto", lifespan="on"))
        thread = threading.Thread(target=uv.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        for _ in range(100):
            if uv.started:
                break
            time.sleep(0.05)
        assert uv.started, "uvicorn did not start"
        yield {"port": port, "voice": voice, "url": f"http://127.0.0.1:{port}"}
        voice.release.set()
        uv.should_exit = True
        thread.join(10)
        sock.close()


def test_websocket_room_works_on_real_uvicorn(running):
    url = f"ws://127.0.0.1:{running['port']}/room/abcd-1234"
    with connect(url, open_timeout=5) as a, connect(url, open_timeout=5) as b:
        assert a.recv(timeout=5) == PEER_JOINED
        a.send('{"type":"offer","sdp":"x"}')
        assert b.recv(timeout=5) == '{"type":"offer","sdp":"x"}'
        b.send('{"type":"answer"}')
        assert a.recv(timeout=5) == '{"type":"answer"}'
        with pytest.raises(InvalidStatus):  # a third person is refused
            connect(url, open_timeout=5)
    with pytest.raises(InvalidStatus):
        connect(f"ws://127.0.0.1:{running['port']}/room/x", open_timeout=5)


def test_health_answers_while_45_voice_checks_wait(running):
    voice = running["voice"]
    voice.started.clear()
    voice.release.clear()

    def post(_):
        return httpx.post(f"{running['url']}/check/voice", files={"file": ("a.wav", b"123")}, data={"consent": "true"}, timeout=60)

    with ThreadPoolExecutor(45) as pool:
        futures = [pool.submit(post, i) for i in range(45)]
        assert voice.started.wait(10)
        time.sleep(1.5)  # let every request reach the server and take a worker thread
        t0 = time.perf_counter()
        health = httpx.get(f"{running['url']}/health", timeout=5)
        took = time.perf_counter() - t0
        voice.release.set()
        codes = [f.result().status_code for f in futures]
    assert health.status_code == 200 and health.json()["busy"] is True
    assert took < 0.25, f"/health took {took:.2f} s"
    assert codes == [200] * 45


def test_photo_is_decoded_off_the_event_loop(running, monkeypatch):
    real_decode = server.decode_image

    def slow_decode(data):
        time.sleep(1.5)  # stands in for a big photo being decoded
        return real_decode(data)

    monkeypatch.setattr(server, "decode_image", slow_decode)
    buffer = io.BytesIO()
    Image.fromarray(np.zeros((32, 32, 3), np.uint8)).save(buffer, "JPEG")

    def post():
        return httpx.post(f"{running['url']}/check/face", files={"file": ("f.jpg", buffer.getvalue())}, data={"consent": "true"}, timeout=30)

    with ThreadPoolExecutor(1) as pool:
        future = pool.submit(post)
        time.sleep(0.4)
        t0 = time.perf_counter()
        health = httpx.get(f"{running['url']}/health", timeout=5)
        took = time.perf_counter() - t0
        assert future.result().status_code == 200
    assert health.status_code == 200
    assert took < 0.25, f"/health took {took:.2f} s while a photo was being decoded"


def test_a_large_upload_is_refused_before_it_is_sent(running):
    """Content-Length over the limit: the 413 comes at once, so nothing of the body is read or written to disk."""
    with socket.create_connection(("127.0.0.1", running["port"]), timeout=5) as s:
        s.sendall(
            b"POST /check/face HTTP/1.1\r\nHost: x\r\nOrigin: https://web.example\r\n"
            b"Content-Type: multipart/form-data; boundary=x\r\nContent-Length: 41943040\r\n\r\n"
        )
        answer = s.recv(4096).decode()  # no body was sent: without the limit this would wait for it
    head, _, body = answer.partition("\r\n\r\n")
    assert head.startswith("HTTP/1.1 413")
    assert "access-control-allow-origin: *" in head.lower()
    assert body == '{"detail":"The file is larger than 25 MB."}'
