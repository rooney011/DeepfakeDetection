import { describe, expect, it } from "vitest";
import { isPlainError } from "../errors";
import { FORBIDDEN } from "../testing";
import { CALL } from "../thresholds";
import { fakeNetwork, fakeStream, fakeTrack, settle } from "./fakes";
import { type Call, ROOM_CODE_PATTERN, callWords, joinCall, makeRoomCode, roomUrl } from "./room";

const SERVER = "https://dfd.example.test";

function setUp(options: Parameters<typeof fakeNetwork>[0] = {}) {
  const fake = fakeNetwork(options);
  const calls: Call[] = [];
  const join = (code: string, name: string, extra: { iceServers?: RTCIceServer[] } = {}) => {
    const tracks = [fakeTrack("audio", `${name}-audio`), fakeTrack("video", `${name}-video`)];
    const call = joinCall({
      serverUrl: SERVER,
      code,
      localStream: fakeStream(...tracks),
      WebSocketImpl: fake.WebSocketImpl,
      PeerConnectionImpl: fake.PeerConnectionImpl,
      fetchImpl: fake.fetchImpl,
      ...extra,
    });
    calls.push(call);
    return { call, tracks };
  };
  const closeAll = () => calls.forEach((c) => c.close());
  return { ...fake, join, closeAll };
}

async function connectedPair(options: Parameters<typeof fakeNetwork>[0] = {}) {
  const s = setUp(options);
  const code = makeRoomCode();
  const a = s.join(code, "a");
  await settle();
  const b = s.join(code, "b");
  await settle();
  return { ...s, a, b, code };
}

describe("room codes and addresses", () => {
  it("makes long random codes that the server accepts", () => {
    const codes = new Set(Array.from({ length: 200 }, () => makeRoomCode()));
    expect(codes.size).toBe(200);
    for (const code of codes) {
      expect(code).toHaveLength(CALL.roomCodeLength);
      expect(code).toMatch(ROOM_CODE_PATTERN);
      expect(code).toMatch(/^[A-Za-z0-9]+$/);
    }
  });

  it("turns the server's https address into the room's wss address", () => {
    expect(roomUrl("https://abc.trycloudflare.com", "Abc123")).toBe("wss://abc.trycloudflare.com/room/Abc123");
    expect(roomUrl("https://abc.trycloudflare.com/", "Abc123")).toBe("wss://abc.trycloudflare.com/room/Abc123");
    expect(roomUrl("http://localhost:8011", "abcd")).toBe("ws://localhost:8011/room/abcd");
    expect(roomUrl("https://host/api/", "abcd")).toBe("wss://host/api/room/abcd");
  });
});

describe("joining a call", () => {
  it("the first person waits, then makes the only offer; the second only answers", async () => {
    const s = setUp();
    const code = makeRoomCode();
    const a = s.join(code, "a");
    await settle();
    expect(a.call.state).toBe("waiting");
    expect(s.net.peers).toHaveLength(0); // nothing is set up before someone joins

    const b = s.join(code, "b");
    await settle();
    const [pa, pb] = [s.peer(0), s.peer(1)];
    expect(pa.calls.filter((c) => c === "createOffer")).toHaveLength(1);
    expect(pa.calls).not.toContain("createAnswer");
    expect(pb.calls).toContain("createAnswer");
    expect(pb.calls).not.toContain("createOffer");
    expect(s.socket(0).sentOfType("offer")).toHaveLength(1);
    expect(s.socket(0).sentOfType("answer")).toHaveLength(0);
    expect(s.socket(1).sentOfType("answer")).toHaveLength(1);
    expect(s.socket(1).sentOfType("offer")).toHaveLength(0);
    expect(a.call.state).toBe("connected");
    expect(b.call.state).toBe("connected");
    s.closeAll();
  });

  it("uses no STUN or TURN server unless the page gives one", async () => {
    const s = setUp();
    const code = makeRoomCode();
    const turn = [{ urls: "turn:turn.example.test", username: "u", credential: "c" }];
    s.join(code, "a");
    await settle();
    s.join(code, "b", { iceServers: turn });
    await settle();
    expect(s.peer(0).config.iceServers).toEqual([]);
    expect(s.peer(1).config.iceServers).toEqual(turn);
    s.closeAll();
  });

  it("passes network addresses both ways, even ones that come before the other side is ready", async () => {
    const { a, b, closeAll, ...s } = await connectedPair({ slowRemoteDescriptionMs: 5 });
    await settle();
    const names = (p: { added: RTCIceCandidateInit[] }) => p.added.map((c) => c.candidate).sort();
    expect(names(s.peer(0))).toEqual(["candidate-2-1", "candidate-2-2"]);
    expect(names(s.peer(1))).toEqual(["candidate-1-1", "candidate-1-2"]);
    expect(s.socket(0).sentOfType("ice")).toHaveLength(2);
    expect(s.socket(1).sentOfType("ice")).toHaveLength(2);
    expect([a.call.state, b.call.state]).toEqual(["connected", "connected"]);
    closeAll();
  });

  it("gives each person the other's video and sound", async () => {
    const { a, b, closeAll } = await connectedPair();
    const fromB = await a.call.remoteStream;
    const fromA = await b.call.remoteStream;
    expect(fromB.getTracks().map((t) => t.id)).toEqual(["b-audio", "b-video"]);
    expect(fromA.getTracks().map((t) => t.id)).toEqual(["a-audio", "a-video"]);
    closeAll();
  });

  it("carries small JSON messages both ways, and keeps ones sent before the channel opened", async () => {
    const s = setUp();
    const code = makeRoomCode();
    const a = s.join(code, "a");
    a.call.send({ type: "early", n: 1 }); // the channel does not exist yet
    await settle();
    const b = s.join(code, "b");
    const atA: unknown[] = [];
    const atB: unknown[] = [];
    a.call.onMessage((m) => atA.push(m));
    b.call.onMessage((m) => atB.push(m));
    await settle();
    b.call.send({ type: "hello", text: "from b" });
    await settle();
    expect(atB).toEqual([{ type: "early", n: 1 }]);
    expect(atA).toEqual([{ type: "hello", text: "from b" }]);
    s.closeAll();
  });
});

describe("when a call cannot go on", () => {
  it("a third person is told the call already has two people", async () => {
    const { closeAll, join, code } = await connectedPair();
    const c = join(code, "c");
    const error = await c.call.ended;
    expect(isPlainError(error)).toBe(true);
    expect(error?.message).toBe(callWords.full);
    await expect(c.call.remoteStream).rejects.toThrow(callWords.full);
    expect(c.call.state).toBe("ended");
    closeAll();
  });

  it("says the room cannot be reached when the server is down", async () => {
    const s = setUp();
    s.net.up = false;
    const a = s.join(makeRoomCode(), "a");
    expect((await a.call.ended)?.message).toBe(callWords.unreachable);
    await expect(a.call.remoteStream).rejects.toThrow(callWords.unreachable);
  });

  it("refuses a link whose code the server would not accept", async () => {
    const s = setUp();
    const a = s.join("no spaces/allowed", "a");
    expect((await a.call.ended)?.message).toBe(callWords.badLink);
    expect(s.net.sockets).toHaveLength(0);
  });

  it("tells the one who stays that the other person left", async () => {
    const { a, b } = await connectedPair();
    const seen: string[] = [];
    a.call.onState((state) => seen.push(state));
    b.call.close();
    const error = await a.call.ended;
    expect(error?.message).toBe(callWords.left);
    expect(a.call.error).toBe(error);
    expect(seen).toEqual(["ended"]);
    expect(await b.call.ended).toBeNull(); // the one who hung up gets no error
  });

  it("ends a call when the other person leaves before it connected", async () => {
    const s = setUp();
    const code = makeRoomCode();
    const a = s.join(code, "a");
    await settle();
    const other = new s.WebSocketImpl(roomUrl(SERVER, code)); // joins, but never answers the offer
    await settle();
    expect(a.call.state).toBe("connecting");
    other.close();
    expect((await a.call.ended)?.message).toBe(callWords.left);
  });

  it("keeps a connected call going when the room's server stops", async () => {
    const { a, b, closeAll, ...s } = await connectedPair();
    s.serverDown();
    await settle();
    expect([a.call.state, b.call.state]).toEqual(["connected", "connected"]);
    closeAll();
  });

  it("says the call was cut off when the connection fails mid-call", async () => {
    const { a, closeAll, ...s } = await connectedPair();
    const pa = s.peer(0);
    pa.connectionState = "failed";
    pa.onconnectionstatechange?.();
    expect((await a.call.ended)?.message).toBe(callWords.lost);
    closeAll();
  });

  it("close() hangs up once, stops the received tracks, and leaves the page's own camera alone", async () => {
    const { a, b, ...s } = await connectedPair();
    const received = (await a.call.remoteStream).getTracks() as unknown as { stopped: boolean }[];
    a.call.close();
    expect(() => a.call.close()).not.toThrow();
    expect(a.call.state).toBe("ended");
    expect(await a.call.ended).toBeNull();
    expect(s.peer(0).closed).toBe(true);
    expect(s.socket(0).closedWith).toBe(1000);
    expect(received.every((t) => t.stopped)).toBe(true);
    expect(a.tracks.some((t) => t.stopped)).toBe(false);
    a.call.send({ type: "after" }); // ignored, does not throw
    b.call.close();
  });

  it("close() before the room opened is safe too", async () => {
    const s = setUp();
    const a = s.join(makeRoomCode(), "a");
    a.call.close();
    a.call.close();
    await settle();
    expect(await a.call.ended).toBeNull();
    await expect(a.call.remoteStream).rejects.toThrow(callWords.closed);
  });

  it("uses plain words only", () => {
    for (const sentence of Object.values(callWords)) {
      expect(sentence).not.toMatch(FORBIDDEN);
      expect(sentence).not.toMatch(/\b(real|safe|spam)\b/i);
    }
  });
});
