"""Thread-safe in-process pub/sub broker for real-time Officer Command Centre SSE updates."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from functools import lru_cache
import threading
from typing import Any
import uuid


class AdminEventBus:
    """Broadcasts sanitized grievance and SLA events to active officer SSE subscribers."""

    def __init__(self, max_queue_size: int = 128) -> None:
        self._lock = threading.Lock()
        self._max_queue_size = max_queue_size
        self._subscribers: dict[str, tuple[asyncio.AbstractEventLoop, asyncio.Queue[dict[str, Any]]]] = {}

    def subscribe(self) -> tuple[str, asyncio.Queue[dict[str, Any]]]:
        """Register the current asyncio loop + queue and return its subscription ID."""
        loop = asyncio.get_running_loop()
        sub_id = uuid.uuid4().hex
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=self._max_queue_size)
        with self._lock:
            self._subscribers[sub_id] = (loop, queue)
        return sub_id, queue

    def unsubscribe(self, sub_id: str) -> None:
        """Remove a closed SSE subscriber cleanly."""
        with self._lock:
            self._subscribers.pop(sub_id, None)

    @property
    def subscriber_count(self) -> int:
        """Return number of currently attached SSE consumers."""
        with self._lock:
            return len(self._subscribers)

    def publish(self, event_type: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
        """Publish an event from any sync or async FastAPI thread without blocking."""
        event = {
            "id": uuid.uuid4().hex[:12],
            "type": event_type,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "data": data or {},
        }
        with self._lock:
            targets = list(self._subscribers.items())

        stale: list[str] = []
        for sub_id, (loop, queue) in targets:
            if loop.is_closed():
                stale.append(sub_id)
                continue

            def _enqueue(q: asyncio.Queue[dict[str, Any]] = queue, ev: dict[str, Any] = event) -> None:
                if q.full():
                    try:
                        q.get_nowait()
                    except asyncio.QueueEmpty:
                        pass
                try:
                    q.put_nowait(ev)
                except asyncio.QueueFull:
                    pass

            try:
                loop.call_soon_threadsafe(_enqueue)
            except RuntimeError:
                stale.append(sub_id)

        if stale:
            with self._lock:
                for sub_id in stale:
                    self._subscribers.pop(sub_id, None)
        return event

    def publish_grievance_event(
        self,
        event_type: str,
        grievance: dict[str, Any],
        message: str,
    ) -> dict[str, Any]:
        """Publish sanitized grievance metadata (strictly excluding PII and complaint text)."""
        return self.publish(
            event_type,
            {
                "grievance_id": grievance.get("grievance_id"),
                "status": grievance.get("status"),
                "priority": grievance.get("priority"),
                "sla_alert_status": grievance.get("sla_alert_status"),
                "department_id": grievance.get("department_id"),
                "taluka": grievance.get("broad_location_taluka"),
                "sensitive": bool(grievance.get("sensitive") or grievance.get("identity_hiding")),
                "message": message,
            },
        )


@lru_cache(maxsize=1)
def get_event_bus() -> AdminEventBus:
    """Return process-wide singleton AdminEventBus."""
    return AdminEventBus()
