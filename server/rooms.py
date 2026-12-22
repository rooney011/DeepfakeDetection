import re
from collections import defaultdict
from typing import Dict, List

from fastapi import WebSocket

ROOM_CODE_RE = re.compile(r"^[A-Za-z0-9_-]{3,32}$")


class RoomManager:
    """
    Transient WebRTC signaling relay for up to two peers per room.
    Stores nothing to disk and clears rooms on disconnect.
    """

    def __init__(self) -> None:
        self._rooms: Dict[str, List[WebSocket]] = defaultdict(list)

    @staticmethod
    def is_valid_code(code: str) -> bool:
        return bool(ROOM_CODE_RE.match(code))

    async def connect(self, code: str, websocket: WebSocket) -> bool:
        peers = self._rooms[code]
        if len(peers) >= 2:
            return False
        await websocket.accept()
        peers.append(websocket)
        return True

    def disconnect(self, code: str, websocket: WebSocket) -> None:
        peers = self._rooms.get(code)
        if not peers:
            return
        if websocket in peers:
            peers.remove(websocket)
        if not peers:
            self._rooms.pop(code, None)

    def peer_count(self, code: str) -> int:
        return len(self._rooms.get(code, []))

    async def relay_to_other(self, code: str, sender: WebSocket, message: str) -> None:
        peers = list(self._rooms.get(code, []))
        for peer in peers:
            if peer is not sender:
                await peer.send_text(message)
