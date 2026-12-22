import { getServerWsUrl } from "./server-client";

export type RoomRole = "caller" | "callee";

type SignalMessage =
  | { type: "ready" }
  | { type: "offer"; sdp: RTCSessionDescriptionInit }
  | { type: "answer"; sdp: RTCSessionDescriptionInit }
  | { type: "ice-candidate"; candidate: RTCIceCandidateInit };

export interface WebRtcRoomCallbacks {
  onStatus?: (status: string) => void;
  onRemoteStream?: (stream: MediaStream) => void;
  onError?: (message: string) => void;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
];

/**
 * Connects two browsers over WebRTC using the FastAPI WS /room/{code} signaling relay.
 * Stores nothing on the server.
 */
export class WebRtcRoomClient {
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private readonly callbacks: WebRtcRoomCallbacks;
  private readonly role: RoomRole;

  constructor(role: RoomRole, callbacks: WebRtcRoomCallbacks = {}) {
    this.role = role;
    this.callbacks = callbacks;
  }

  async join(
    roomCode: string,
    serverUrl: string,
    localStream?: MediaStream,
  ): Promise<void> {
    this.close();
    this.localStream = localStream ?? null;

    const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
    this.pc = pc;

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) {
        this.callbacks.onRemoteStream?.(stream);
      }
    };

    pc.onconnectionstatechange = () => {
      this.callbacks.onStatus?.(`Peer connection: ${pc.connectionState}`);
    };

    const wsUrl = getServerWsUrl(roomCode, serverUrl);
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    pc.onicecandidate = (event) => {
      if (event.candidate && ws.readyState === WebSocket.OPEN) {
        this.sendSignal({
          type: "ice-candidate",
          candidate: event.candidate.toJSON(),
        });
      }
    };

    ws.onopen = () => {
      this.callbacks.onStatus?.(`Joined signaling room ${roomCode} as ${this.role}.`);
      this.sendSignal({ type: "ready" });
    };

    ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as SignalMessage;
        if (msg.type === "ready" && this.role === "caller") {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          this.sendSignal({ type: "offer", sdp: offer });
        } else if (msg.type === "offer") {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.sendSignal({ type: "answer", sdp: answer });
        } else if (msg.type === "answer") {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        } else if (msg.type === "ice-candidate") {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        }
      } catch (err) {
        this.callbacks.onError?.(err instanceof Error ? err.message : String(err));
      }
    };

    ws.onerror = () => {
      this.callbacks.onError?.("WebSocket signaling error.");
    };

    ws.onclose = () => {
      this.callbacks.onStatus?.("Signaling room disconnected.");
    };
  }

  private sendSignal(msg: SignalMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  close(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
  }
}
