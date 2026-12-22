// Fakes for the call tests: a room that behaves like server/app/main.py's /room/{code}, and peer connections that
// "connect" once both sides hold an offer and an answer. Not exported from the package.

export interface FakeTrack {
  kind: string;
  id: string;
  stopped: boolean;
  stop(): void;
}

export function fakeTrack(kind: string, id: string): FakeTrack {
  return { kind, id, stopped: false, stop() { this.stopped = true; } };
}

export function fakeStream(...tracks: FakeTrack[]): MediaStream {
  const list = [...tracks];
  return { id: `stream-${tracks.map((t) => t.id).join("-")}`, getTracks: () => list, addTrack: (t: FakeTrack) => list.push(t) } as unknown as MediaStream;
}

const later = (f: () => void, ms = 0): void => void setTimeout(f, ms);

/** Lets every pending fake event run. */
export const settle = async (rounds = 20): Promise<void> => {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setTimeout(r, 1));
};

export function fakeNetwork(options: { slowRemoteDescriptionMs?: number } = {}) {
  const rooms = new Map<string, FakeSocket[]>();
  const sockets: FakeSocket[] = [];
  const peers: FakePeer[] = [];
  const net = { up: true, sockets, peers, rooms };

  class FakeSocket {
    readyState = 0;
    onopen: ((e: unknown) => void) | null = null;
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: ((e: unknown) => void) | null = null;
    onclose: ((e: { code: number; reason: string }) => void) | null = null;
    readonly sent: string[] = [];
    readonly code: string;
    closedWith: number | null = null;

    constructor(readonly url: string) {
      sockets.push(this);
      this.code = decodeURIComponent(url.split("/room/")[1] ?? "");
      later(() => this.connect());
    }

    private connect(): void {
      const room = rooms.get(this.code) ?? [];
      if (!net.up || room.length >= 2) {
        // What a browser sees when the server is down, or when it closes the socket before accepting it.
        this.readyState = 3;
        this.onerror?.({});
        this.onclose?.({ code: 1006, reason: "" });
        return;
      }
      room.push(this);
      rooms.set(this.code, room);
      this.readyState = 1;
      this.onopen?.({});
      for (const p of room) if (p !== this) p.deliver('{"type":"peer-joined"}');
    }

    deliver(text: string): void {
      later(() => {
        if (this.readyState === 1) this.onmessage?.({ data: text });
      });
    }

    send(text: string): void {
      if (this.readyState !== 1) throw new Error("socket not open");
      this.sent.push(text);
      for (const p of rooms.get(this.code) ?? []) if (p !== this) p.deliver(text);
    }

    close(code = 1000): void {
      if (this.closedWith !== null) return;
      this.closedWith = code;
      this.leave();
      later(() => this.onclose?.({ code, reason: "" }));
    }

    /** The server's side of a person leaving: the other one hears "peer-left". */
    private leave(): void {
      const room = rooms.get(this.code) ?? [];
      if (!room.includes(this)) return;
      const left = room.filter((p) => p !== this);
      rooms.set(this.code, left);
      this.readyState = 3;
      for (const p of left) p.deliver('{"type":"peer-left"}');
    }

    sentOfType(type: string): Record<string, unknown>[] {
      return this.sent.map((s) => JSON.parse(s) as Record<string, unknown>).filter((m) => m.type === type);
    }
  }

  class FakeChannel {
    readyState: "connecting" | "open" | "closed" = "connecting";
    onopen: (() => void) | null = null;
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onclose: (() => void) | null = null;
    other: FakeChannel | null = null;
    readonly sent: string[] = [];

    constructor(readonly label: string) {}

    open(): void {
      this.readyState = "open";
      this.onopen?.();
    }

    send(text: string): void {
      if (this.readyState !== "open") throw new Error("channel not open");
      this.sent.push(text);
      const other = this.other;
      later(() => {
        if (other?.readyState === "open") other.onmessage?.({ data: text });
      });
    }

    close(): void {
      if (this.readyState === "closed") return;
      this.readyState = "closed";
      const other = this.other;
      later(() => {
        if (other && other.readyState !== "closed") {
          other.readyState = "closed";
          other.onclose?.();
        }
      });
    }
  }

  class FakePeer {
    readonly id: number;
    connectionState = "new";
    localDescription: { type: string; sdp: string } | null = null;
    remoteDescription: { type: string; sdp: string } | null = null;
    onicecandidate: ((e: { candidate: { toJSON(): RTCIceCandidateInit } | null }) => void) | null = null;
    ontrack: ((e: { track: FakeTrack; streams: MediaStream[] }) => void) | null = null;
    ondatachannel: ((e: { channel: FakeChannel }) => void) | null = null;
    onconnectionstatechange: (() => void) | null = null;
    readonly calls: string[] = [];
    readonly tracks: { track: FakeTrack; stream: MediaStream }[] = [];
    readonly added: RTCIceCandidateInit[] = [];
    channel: FakeChannel | null = null;
    other: FakePeer | null = null;
    closed = false;
    private linked = false;

    constructor(readonly config: RTCConfiguration) {
      peers.push(this);
      this.id = peers.length;
    }

    addTrack(track: FakeTrack, stream: MediaStream): void {
      this.tracks.push({ track, stream });
    }

    createDataChannel(label: string): FakeChannel {
      this.channel = new FakeChannel(label);
      return this.channel;
    }

    async createOffer(): Promise<{ type: string; sdp: string }> {
      this.calls.push("createOffer");
      return { type: "offer", sdp: `offer-from-${this.id}` };
    }

    async createAnswer(): Promise<{ type: string; sdp: string }> {
      this.calls.push("createAnswer");
      return { type: "answer", sdp: `answer-from-${this.id}` };
    }

    async setLocalDescription(d: { type: string; sdp: string }): Promise<void> {
      this.calls.push(`setLocal:${d.type}`);
      this.localDescription = d;
      later(() => {
        for (const n of [1, 2]) {
          const init = { candidate: `candidate-${this.id}-${n}`, sdpMid: "0", sdpMLineIndex: 0 };
          this.onicecandidate?.({ candidate: { toJSON: () => init } });
        }
        this.onicecandidate?.({ candidate: null });
      });
      this.maybeConnect();
    }

    async setRemoteDescription(d: { type: string; sdp: string }): Promise<void> {
      this.calls.push(`setRemote:${d.type}`);
      if (options.slowRemoteDescriptionMs) await new Promise((r) => setTimeout(r, options.slowRemoteDescriptionMs));
      this.remoteDescription = d;
      const from = peers[Number(d.sdp.split("-from-")[1]) - 1];
      if (from) {
        this.other = from;
        from.other = this;
      }
      this.maybeConnect();
    }

    async addIceCandidate(c: RTCIceCandidateInit): Promise<void> {
      if (this.remoteDescription === null) throw new Error("addIceCandidate before the remote description");
      this.added.push(c);
    }

    close(): void {
      this.closed = true;
      this.connectionState = "closed";
      this.channel?.close();
    }

    private maybeConnect(): void {
      const o = this.other;
      if (!o || this.linked) return;
      const ready = (p: FakePeer) => p.localDescription !== null && p.remoteDescription !== null;
      if (!ready(this) || !ready(o)) return;
      this.linked = o.linked = true;
      const offerer = this.localDescription?.type === "offer" ? this : o;
      const answerer = offerer === this ? o : this;
      later(() => {
        for (const [to, from] of [[offerer, answerer], [answerer, offerer]] as const) {
          for (const { track, stream } of from.tracks) to.ontrack?.({ track, streams: [stream] });
        }
        const theirs = new FakeChannel(offerer.channel?.label ?? "");
        answerer.channel = theirs;
        if (offerer.channel) {
          offerer.channel.other = theirs;
          theirs.other = offerer.channel;
        }
        answerer.ondatachannel?.({ channel: theirs });
        for (const p of [offerer, answerer]) {
          p.connectionState = "connected";
          p.onconnectionstatechange?.();
        }
        offerer.channel?.open();
        theirs.open();
      });
    }
  }

  /** The server stops: every socket closes, and nobody hears "peer-left". */
  const serverDown = (): void => {
    net.up = false;
    rooms.clear();
    for (const socket of sockets) {
      if (socket.readyState !== 1) continue;
      socket.readyState = 3;
      socket.onclose?.({ code: 1006, reason: "" });
    }
  };

  const fetchImpl = (async () => {
    if (!net.up) throw new TypeError("Failed to fetch");
    return { ok: true, status: 200 };
  }) as unknown as typeof fetch;

  return {
    net,
    WebSocketImpl: FakeSocket as unknown as typeof WebSocket,
    PeerConnectionImpl: FakePeer as unknown as typeof RTCPeerConnection,
    fetchImpl,
    serverDown,
    socket: (i: number) => sockets[i] as FakeSocket,
    peer: (i: number) => peers[i] as FakePeer,
  };
}
