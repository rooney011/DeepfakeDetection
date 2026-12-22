"""The live-call room, driven at the ASGI level so the timing of each network send can be controlled."""
import asyncio

from app.main import PEER_JOINED, PEER_LEFT, create_app

CODE = "abcd-1234"


class Peer:
    """One browser. slow: every send to it yields first, like a real network. dead: sends to it fail."""

    def __init__(self, app, slow=False):
        self.app, self.slow, self.dead = app, slow, False
        self.inbox: asyncio.Queue = asyncio.Queue()
        self.got: list[str] = []
        self.answered = asyncio.Event()
        self.accepted = False
        self.closed_with = None

    async def receive(self):
        return await self.inbox.get()

    async def send(self, message):
        if self.slow:
            await asyncio.sleep(0.01)
        if message["type"] == "websocket.accept":
            self.accepted = True
            self.answered.set()
        elif message["type"] == "websocket.close":
            self.closed_with = message.get("code")
            self.answered.set()
        elif message["type"] == "websocket.send":
            if self.dead:
                raise OSError("connection gone")
            self.got.append(message.get("text"))

    def join(self, code=CODE) -> asyncio.Task:
        path = f"/room/{code}"
        scope = {"type": "websocket", "path": path, "raw_path": path.encode(), "query_string": b"", "headers": [],
                 "scheme": "ws", "server": ("test", 80), "client": ("test", 1), "root_path": "", "subprotocols": [],
                 "app": self.app}
        self.inbox.put_nowait({"type": "websocket.connect"})
        return asyncio.create_task(self.app(scope, self.receive, self.send))

    def says(self, text):
        self.inbox.put_nowait({"type": "websocket.receive", "text": text})

    def hangs_up(self):
        self.inbox.put_nowait({"type": "websocket.disconnect", "code": 1000})


def app_with_rooms():
    return create_app({"voice": object(), "face": object()})


def test_two_people_joining_at_once_cannot_both_get_in():
    async def scenario():
        app = app_with_rooms()
        a = Peer(app, slow=True)
        ta = a.join()
        await a.answered.wait()
        await asyncio.sleep(0.05)
        b, c = Peer(app, slow=True), Peer(app, slow=True)
        tasks = [b.join(), c.join()]
        await asyncio.gather(b.answered.wait(), c.answered.wait())
        await asyncio.sleep(0.1)
        a.says('{"type":"offer"}')
        await asyncio.sleep(0.1)
        for p in (a, b, c):
            p.hangs_up()
        await asyncio.wait_for(asyncio.gather(ta, *tasks), 2)
        return a, b, c

    a, b, c = asyncio.run(scenario())
    inside = [p for p in (b, c) if p.accepted]
    outside = [p for p in (b, c) if not p.accepted]
    assert len(inside) == 1 and len(outside) == 1
    assert outside[0].closed_with == 1008 and outside[0].got == []
    assert a.got.count(PEER_JOINED) == 1
    assert inside[0].got == ['{"type":"offer"}', PEER_LEFT]  # the offer, then A hanging up


def test_a_dead_connection_does_not_throw_the_other_person_out():
    async def scenario():
        app = app_with_rooms()
        a, b = Peer(app), Peer(app)
        ta = a.join()
        await a.answered.wait()
        tb = b.join()
        await b.answered.wait()
        await asyncio.sleep(0.05)
        b.dead = True  # B's connection is gone; B's handler has not seen it yet
        a.says('{"type":"ice"}')
        await asyncio.sleep(0.1)
        a_still_running = not ta.done()
        # A is still in the room: a new person can join and reach A.
        c = Peer(app)
        tc = c.join()
        await c.answered.wait()
        await asyncio.sleep(0.05)
        a.says('{"type":"offer"}')
        await asyncio.sleep(0.05)
        b.hangs_up()
        await asyncio.sleep(0.05)
        a.hangs_up()
        c.hangs_up()
        await asyncio.wait_for(asyncio.gather(ta, tb, tc), 2)
        return a_still_running, a, b, c, ta

    a_still_running, a, b, c, ta = asyncio.run(scenario())
    assert a_still_running
    assert ta.exception() is None
    assert a.got == [PEER_JOINED, PEER_LEFT, PEER_JOINED], "B's late clean-up must not send A a second peer-left"
    assert c.accepted and c.got == ['{"type":"offer"}', PEER_LEFT]  # the offer, then A hanging up


def test_room_is_removed_when_empty_and_a_new_one_works():
    async def scenario():
        app = app_with_rooms()
        a, b = Peer(app), Peer(app)
        ta, tb = a.join(), b.join()
        await asyncio.gather(a.answered.wait(), b.answered.wait())
        a.hangs_up()
        b.hangs_up()
        await asyncio.wait_for(asyncio.gather(ta, tb), 2)
        c, d = Peer(app), Peer(app)
        tc = c.join()
        await c.answered.wait()
        td = d.join()
        await d.answered.wait()
        await asyncio.sleep(0.05)
        c.hangs_up()
        d.hangs_up()
        await asyncio.wait_for(asyncio.gather(tc, td), 2)
        return c, d

    c, d = asyncio.run(scenario())
    assert c.accepted and d.accepted and c.got[:1] == [PEER_JOINED]


def test_bad_code_is_refused_and_leaves_no_room_behind():
    async def scenario():
        app = app_with_rooms()
        bad = Peer(app)
        task = bad.join("x")
        await bad.answered.wait()
        await asyncio.wait_for(task, 2)
        return bad

    bad = asyncio.run(scenario())
    assert not bad.accepted and bad.closed_with == 1008
