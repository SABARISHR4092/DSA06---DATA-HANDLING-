import json
import logging
from typing import Set, Dict, Any
from fastapi import WebSocket

logger = logging.getLogger("earthwatch.broadcaster")

class Broadcaster:
    def __init__(self):
        self.active_connections: Set[WebSocket] = set()

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.add(websocket)
        logger.info("WebSocket client connected. Total active: %d", len(self.active_connections))

    def disconnect(self, websocket: WebSocket):
        self.active_connections.discard(websocket)
        logger.info("WebSocket client disconnected. Total active: %d", len(self.active_connections))

    async def broadcast_event(self, event_data: Dict[str, Any]):
        """Broadcasts a newly ingested or updated hazard event to all connected clients."""
        if not self.active_connections:
            return
        payload = {
            "type": "HAZARD_UPDATE",
            "data": event_data
        }
        await self._send_all(payload)

    async def broadcast_alert(self, alert_data: Dict[str, Any]):
        """Broadcasts an urgent hazard alert (severity extreme or Red alert)."""
        if not self.active_connections:
            return
        payload = {
            "type": "EMERGENCY_ALERT",
            "data": alert_data
        }
        await self._send_all(payload)

    async def _send_all(self, payload: Dict[str, Any]):
        message = json.dumps(payload)
        dead_connections = set()
        for conn in self.active_connections:
            try:
                await conn.send_text(message)
            except Exception as e:
                logger.debug("Failed sending to client: %s; queueing for removal", e)
                dead_connections.add(conn)
        for dead in dead_connections:
            self.active_connections.discard(dead)

broadcaster = Broadcaster()
