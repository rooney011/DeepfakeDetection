// The two-person video call the live check runs over (CLAUDE.md sections 4, 5 and 6): WebRTC between two browsers,
// set up through the model server's small WebSocket room (/room/{code}). The room only passes setup messages
// between the two people and stores nothing. Video and sound go straight from one browser to the other.
//
// Who does what: the first person in the room waits. When the server says someone joined ("peer-joined"), the first
// person makes the offer. The second person never gets "peer-joined", so they wait for the offer and answer it.
// Network addresses (ICE candidates) are passed through the room as they are found. One data channel carries small
// JSON messages, such as the live check's instructions (session.ts).
//
// No STUN or TURN server is built in: iceServers defaults to none, which works when both devices are on the same
// network. Phones on mobile data usually need a TURN server; the team must choose one (see the report to the team).
// Browser only.

import { PlainError } from "../errors";

// Limits. These move to thresholds.ts later.
/** How long to wait for the room to open before saying it cannot be reached. */
export const ROOM_OPEN_TIMEOUT_MS = 10_000;
/** How long the reachability check waits, when the room refused us, before saying it cannot be reached. */
export const ROOM_PROBE_TIMEOUT_MS = 5_000;
/** How long the two browsers get to connect, from the moment they start, before the call is given up. */
export const CALL_CONNECT_TIMEOUT_MS = 30_000;
/** Longest setup message. The server drops anything longer than 64,000 characters. */
export const MAX_SIGNAL_CHARS = 64_000;
/** Longest data channel message, in characters of JSON. Small messages only. */
export const MAX_MESSAGE_CHARS = 16_000;
/** Messages kept while the data channel is still opening. Older ones are dropped beyond this. */
export const MAX_QUEUED_MESSAGES = 32;
/** Characters in a new room code. 24 characters from 62 give about 143 bits: too many to guess. */
export const ROOM_CODE_LENGTH = 24;

/** The server's room code pattern (server/app/main.py). */
export const ROOM_CODE_PATTERN = /^[A-Za-z0-9-]{4,32}$/;

/** Sentences a person may read. Each needs Telugu and Hindi entries in engine/src/i18n. */
export const callWords = {
  badLink: "This call link is not valid. Ask for a new link.",
  unreachable: "Could not reach the call room. Check the connection and try again.",
  full: "This call already has two people. Ask for a new link.",
  left: "The other person left the call.",
  failed: "The call could not connect. Try again, or use another network.",
  lost: "The call was cut off. Try again.",
  closed: "The call has ended.",
} as const;

/** opening: reaching the room. waiting: in the room, nobody to connect to yet. connecting: setting up the call. */
export type CallState = "opening" | "waiting" | "connecting" | "connected" | "ended";

/** A small JSON message sent over the call's data channel. */
export interface CallMessage {
  type: string;
  [key: string]: unknown;
}

export interface Call {
  /** The other person's video and sound. Rejects with a PlainError if the call ends before they arrive. */
  readonly remoteStream: Promise<MediaStream>;
  /** Sends a small JSON message to the other person. Kept until the channel opens; ignored once the call ended. */
  send(message: CallMessage): void;
  /** Every message the other person sends. Returns a function that stops listening. */
  onMessage(handler: (message: CallMessage) => void): () => void;
  readonly state: CallState;
  /** Every change of state. Returns a function that stops listening. */
  onState(handler: (state: CallState) => void): () => void;
  /** Why the call ended: a PlainError, or null when this page closed it. Null while the call is on. */
  readonly error: PlainError | null;
  /** Settles once the call ends, with the same value as error. Never rejects. */
  readonly ended: Promise<PlainError | null>;
  /**
   * Hangs up: closes the data channel, the connection and the room, and stops the received tracks.
   * The page's own camera (localStream) is the page's: it is not stopped. Safe to call more than once.
   */
  close(): void;
}

export interface JoinOptions {
  /** The model server's address, for example https://abc.trycloudflare.com. The room is at wss://.../room/{code}. */
  serverUrl: string;
  /** The room code from the link. makeRoomCode() makes a new one. */
  code: string;
  /** This person's camera and microphone, sent to the other person. */
  localStream: MediaStream;
  /** STUN and TURN servers. None by default: then only devices on the same network can connect. */
  iceServers?: RTCIceServer[];
  /** Only tests replace these. */
  WebSocketImpl?: typeof WebSocket;
  PeerConnectionImpl?: typeof RTCPeerConnection;
  fetchImpl?: typeof fetch;
}

/** A new room code that nobody can guess, in the server's pattern. */
export function makeRoomCode(length: number = ROOM_CODE_LENGTH): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const limit = 256 - (256 % alphabet.length); // bytes at or above this are dropped, so every character is equally likely
  let code = "";
  while (code.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length * 2));
    for (const byte of bytes) {
      if (byte < limit && code.length < length) code += alphabet[byte % alphabet.length];
    }
  }
  return code;
}

/** The room's WebSocket address: https becomes wss, http becomes ws, and any path on the server is kept. */
export function roomUrl(serverUrl: string, code: string): string {
  const url = new URL(serverUrl);
  const scheme: Record<string, string> = { "https:": "wss:", "http:": "ws:", "wss:": "wss:", "ws:": "ws:" };
  const protocol = scheme[url.protocol];
  if (protocol === undefined) throw new Error(`Not a web address: ${serverUrl}`);
  url.protocol = protocol;
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/room/${encodeURIComponent(code)}`;
  url.search = "";
  url.hash = "";
  return url.toString();
}

/** Joins the room and starts the call. Returns at once; every failure ends the call with a PlainError. */
export function joinCall(options: JoinOptions): Call {
  return new RoomCall(options);
}

type Signal =
  | { type: "peer-joined" }
  | { type: "peer-left" }
  | { type: "offer"; sdp: string }
  | { type: "answer"; sdp: string }
  | { type: "ice"; candidate: RTCIceCandidateInit };

// WebSocket.CLOSE codes the server may use to turn someone away: 1008 today (it closes before accepting, which a
// browser only sees as a failed connection), 4409 if it ever says so after accepting.
const FULL_CLOSE_CODES = new Set([1008, 4409]);

class RoomCall implements Call {
  readonly remoteStream: Promise<MediaStream>;
  readonly ended: Promise<PlainError | null>;
  private _state: CallState = "opening";
  private _error: PlainError | null = null;
  private socket: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private opened = false;
  private remoteSet = false;
  private readonly pendingIce: RTCIceCandidateInit[] = [];
  private readonly outbox: string[] = [];
  private readonly messageHandlers = new Set<(message: CallMessage) => void>();
  private readonly stateHandlers = new Set<(state: CallState) => void>();
  private readonly remoteTracks = new Set<MediaStreamTrack>();
  private remote: MediaStream | null = null;
  private resolveRemote!: (stream: MediaStream) => void;
  private rejectRemote!: (error: PlainError) => void;
  private resolveEnded!: (error: PlainError | null) => void;
  private openTimer: ReturnType<typeof setTimeout> | undefined;
  private connectTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly o: JoinOptions) {
    this.remoteStream = new Promise<MediaStream>((resolve, reject) => {
      this.resolveRemote = resolve;
      this.rejectRemote = reject;
    });
    this.remoteStream.catch(() => undefined); // a page that never waits for the stream must not see an unhandled error
    this.ended = new Promise((resolve) => (this.resolveEnded = resolve));
    if (!ROOM_CODE_PATTERN.test(o.code)) {
      this.finish(new PlainError(callWords.badLink));
      return;
    }
    this.openRoom();
  }

  get state(): CallState {
    return this._state;
  }

  get error(): PlainError | null {
    return this._error;
  }

  send(message: CallMessage): void {
    if (this._state === "ended") return;
    const text = JSON.stringify(message);
    if (text.length > MAX_MESSAGE_CHARS) throw new Error(`Call messages must be under ${MAX_MESSAGE_CHARS} characters.`);
    if (this.channel?.readyState === "open") {
      this.channel.send(text);
      return;
    }
    this.outbox.push(text);
    if (this.outbox.length > MAX_QUEUED_MESSAGES) this.outbox.shift();
  }

  onMessage(handler: (message: CallMessage) => void): () => void {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  onState(handler: (state: CallState) => void): () => void {
    this.stateHandlers.add(handler);
    return () => this.stateHandlers.delete(handler);
  }

  close(): void {
    this.finish(null);
  }

  // The room.

  private openRoom(): void {
    let url: string;
    try {
      url = roomUrl(this.o.serverUrl, this.o.code);
    } catch {
      this.finish(new PlainError(callWords.unreachable));
      return;
    }
    const Socket = this.o.WebSocketImpl ?? WebSocket;
    let socket: WebSocket;
    try {
      socket = new Socket(url);
    } catch {
      this.finish(new PlainError(callWords.unreachable));
      return;
    }
    this.socket = socket;
    this.openTimer = setTimeout(() => this.finish(new PlainError(callWords.unreachable)), ROOM_OPEN_TIMEOUT_MS);
    socket.onopen = () => {
      clearTimeout(this.openTimer);
      this.opened = true;
      if (this._state === "opening") this.setState("waiting");
    };
    socket.onmessage = (event: MessageEvent) => this.onSignal(event.data);
    socket.onerror = () => undefined; // onclose follows and says what happened
    socket.onclose = (event: CloseEvent) => void this.onSocketClosed(event.code);
  }

  private async onSocketClosed(code: number): Promise<void> {
    this.socket = null;
    if (this._state === "ended") return;
    clearTimeout(this.openTimer);
    if (FULL_CLOSE_CODES.has(code)) {
      this.finish(new PlainError(callWords.full));
      return;
    }
    if (!this.opened) {
      // A browser shows a refused room and an unreachable server the same way. If the server answers a plain
      // request, it is up, and a valid code is refused only when the room already has two people.
      const reachable = await this.serverAnswers();
      this.finish(new PlainError(reachable ? callWords.full : callWords.unreachable));
      return;
    }
    // Once the two browsers are connected the room is no longer needed: the call goes on without it.
    if (this._state !== "connected") this.finish(new PlainError(callWords.unreachable));
  }

  private async serverAnswers(): Promise<boolean> {
    const send = this.o.fetchImpl ?? globalThis.fetch?.bind(globalThis);
    if (send === undefined) return false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ROOM_PROBE_TIMEOUT_MS);
    try {
      const base = this.o.serverUrl.replace(/\/+$/, "").replace(/^ws(s?):/, "http$1:");
      await send(`${base}/health`, { method: "GET", cache: "no-store", signal: controller.signal });
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  private signal(message: Signal): void {
    const text = JSON.stringify(message);
    if (text.length > MAX_SIGNAL_CHARS) return; // the server would drop it anyway
    if (this.socket?.readyState === 1) this.socket.send(text); // 1 is WebSocket.OPEN
  }

  private onSignal(data: unknown): void {
    if (this._state === "ended") return;
    const message = readSignal(data);
    if (message === null) return;
    switch (message.type) {
      case "peer-joined":
        // Only the first person hears that someone joined, so only they make the offer.
        if (this.pc === null) void this.makeOffer();
        return;
      case "peer-left":
        this.finish(new PlainError(callWords.left));
        return;
      case "offer":
        if (this.pc === null) void this.answer(message.sdp);
        return;
      case "answer":
        if (this.pc !== null && !this.remoteSet) void this.takeAnswer(message.sdp);
        return;
      case "ice":
        if (this.remoteSet && this.pc !== null) {
          this.pc.addIceCandidate(message.candidate).catch(() => undefined); // one bad address must not end the call
        } else {
          this.pendingIce.push(message.candidate);
        }
        return;
    }
  }

  // The connection.

  private startConnection(): RTCPeerConnection {
    const Peer = this.o.PeerConnectionImpl ?? RTCPeerConnection;
    const pc = new Peer({ iceServers: this.o.iceServers ?? [] });
    this.pc = pc;
    this.setState("connecting");
    this.connectTimer = setTimeout(() => {
      if (this._state !== "connected") this.finish(new PlainError(callWords.failed));
    }, CALL_CONNECT_TIMEOUT_MS);
    pc.onicecandidate = (event: RTCPeerConnectionIceEvent) => {
      if (event.candidate) this.signal({ type: "ice", candidate: event.candidate.toJSON() });
    };
    pc.ontrack = (event: RTCTrackEvent) => this.onTrack(event);
    pc.ondatachannel = (event: RTCDataChannelEvent) => this.useChannel(event.channel);
    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === "connected" && this._state === "connecting") {
        clearTimeout(this.connectTimer);
        this.setState("connected");
      } else if (state === "failed") {
        this.finish(new PlainError(this._state === "connected" ? callWords.lost : callWords.failed));
      }
    };
    for (const track of this.o.localStream.getTracks()) pc.addTrack(track, this.o.localStream);
    return pc;
  }

  private async makeOffer(): Promise<void> {
    try {
      const pc = this.startConnection();
      this.useChannel(pc.createDataChannel("dfd", { ordered: true }));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (this._state === "ended") return;
      this.signal({ type: "offer", sdp: pc.localDescription?.sdp ?? offer.sdp ?? "" });
    } catch {
      this.finish(new PlainError(callWords.failed));
    }
  }

  private async answer(sdp: string): Promise<void> {
    try {
      const pc = this.startConnection();
      await pc.setRemoteDescription({ type: "offer", sdp });
      this.remoteDescriptionSet();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      if (this._state === "ended") return;
      this.signal({ type: "answer", sdp: pc.localDescription?.sdp ?? answer.sdp ?? "" });
    } catch {
      this.finish(new PlainError(callWords.failed));
    }
  }

  private async takeAnswer(sdp: string): Promise<void> {
    try {
      await this.pc?.setRemoteDescription({ type: "answer", sdp });
      this.remoteDescriptionSet();
    } catch {
      this.finish(new PlainError(callWords.failed));
    }
  }

  /** Addresses that came before the other person's description was in place are added now. */
  private remoteDescriptionSet(): void {
    this.remoteSet = true;
    for (const candidate of this.pendingIce.splice(0)) this.pc?.addIceCandidate(candidate).catch(() => undefined);
  }

  private onTrack(event: RTCTrackEvent): void {
    if (this._state === "ended") {
      event.track.stop();
      return;
    }
    this.remoteTracks.add(event.track);
    this.remote ??= event.streams[0] ?? new MediaStream();
    if (!this.remote.getTracks().includes(event.track)) this.remote.addTrack(event.track);
    this.resolveRemote(this.remote);
  }

  private useChannel(channel: RTCDataChannel): void {
    if (this.channel !== null) return; // one channel per call
    this.channel = channel;
    channel.onopen = () => {
      for (const text of this.outbox.splice(0)) channel.send(text);
    };
    channel.onmessage = (event: MessageEvent) => this.onChannelMessage(event.data);
    channel.onclose = () => {
      // The other person closed the call. The room usually says so first.
      if (this._state === "connected") this.finish(new PlainError(callWords.left));
    };
  }

  private onChannelMessage(data: unknown): void {
    if (this._state === "ended" || typeof data !== "string" || data.length > MAX_MESSAGE_CHARS) return;
    let message: unknown;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }
    if (!isRecord(message) || typeof message.type !== "string") return;
    for (const handler of [...this.messageHandlers]) {
      try {
        handler(message as CallMessage);
      } catch {
        // one page handler's error must not stop the others
      }
    }
  }

  // Ending.

  private setState(state: CallState): void {
    if (this._state === state || this._state === "ended") return;
    this._state = state;
    for (const handler of [...this.stateHandlers]) {
      try {
        handler(state);
      } catch {
        // ignored on purpose
      }
    }
  }

  /** Ends the call once: with a PlainError when something went wrong, with null when this page hung up. */
  private finish(error: PlainError | null): void {
    if (this._state === "ended") return;
    this._error = error;
    clearTimeout(this.openTimer);
    clearTimeout(this.connectTimer);
    const channel = this.channel;
    const pc = this.pc;
    const socket = this.socket;
    this.channel = null;
    this.pc = null;
    this.socket = null;
    this.outbox.length = 0;
    this.pendingIce.length = 0;
    if (channel) {
      channel.onopen = channel.onmessage = channel.onclose = null;
      quietly(() => channel.close());
    }
    if (pc) {
      pc.onicecandidate = pc.ontrack = pc.ondatachannel = pc.onconnectionstatechange = null;
      quietly(() => pc.close());
    }
    if (socket) {
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
      quietly(() => socket.close(1000));
    }
    for (const track of this.remoteTracks) quietly(() => track.stop());
    this.remoteTracks.clear();
    this.rejectRemote(error ?? new PlainError(callWords.closed));
    this.setState("ended");
    this.resolveEnded(error);
  }
}

function readSignal(data: unknown): Signal | null {
  if (typeof data !== "string" || data.length > MAX_SIGNAL_CHARS) return null;
  let m: unknown;
  try {
    m = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isRecord(m)) return null;
  switch (m.type) {
    case "peer-joined":
    case "peer-left":
      return { type: m.type };
    case "offer":
    case "answer":
      return typeof m.sdp === "string" ? { type: m.type, sdp: m.sdp } : null;
    case "ice":
      return isRecord(m.candidate) && typeof m.candidate.candidate === "string"
        ? { type: "ice", candidate: m.candidate as RTCIceCandidateInit }
        : null;
    default:
      return null;
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function quietly(f: () => void): void {
  try {
    f();
  } catch {
    // closing something already closed is fine
  }
}
