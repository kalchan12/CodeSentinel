"""In-process scan events broadcaster (best-effort progress status channel).

The frontend currently polls the API; this lightweight in-process channel
allows future SSE/live subscribers to receive events without external brokers.
"""

from __future__ import annotations

import asyncio
import logging
from collections import defaultdict
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

logger = logging.getLogger(__name__)

_subscribers: dict[int, set[asyncio.Queue[dict[str, Any]]]] = defaultdict(set)


def publish_scan_event(scan_id: int, payload: dict[str, Any]) -> None:
    """Publish a scan event to any active in-process subscribers (best-effort)."""
    logger.debug("scan_event scan_id=%d keys=%s", scan_id, sorted(payload.keys()))
    queues = list(_subscribers.get(scan_id, ()))
    for queue in queues:
        try:
            queue.put_nowait(payload)
        except asyncio.QueueFull:
            # Events are best-effort; polling remains the source of truth.
            pass


@asynccontextmanager
async def subscribe_scan_events(
    scan_id: int, maxsize: int = 100
) -> AsyncIterator[asyncio.Queue[dict[str, Any]]]:
    """Subscribe to in-process events for ``scan_id``."""
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=maxsize)
    _subscribers[scan_id].add(queue)
    try:
        yield queue
    finally:
        _subscribers[scan_id].discard(queue)
        if not _subscribers[scan_id]:
            _subscribers.pop(scan_id, None)
