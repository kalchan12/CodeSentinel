"""Terminal WebSocket endpoint providing pseudo-terminal (PTY) access to AI CLIs and shell."""

from __future__ import annotations

import asyncio
import json
import logging
import os
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.config import settings
from app.models.project import Project
from app.services import project_service
from app.services.pty_service import PTYSession

logger = logging.getLogger(__name__)

router = APIRouter(tags=["terminal"])

MAX_ROWS = 200
MAX_COLS = 500
MAX_PROMPT_LENGTH = 4000
WS_POLICY_VIOLATION = 1008

# Allowed base commands for security
ALLOWED_COMMANDS: dict[str, list[str]] = {
    "bash": ["/bin/bash"],
    "sh": ["/bin/sh"],
    "opencode": ["opencode"],
    "opencode-auth": ["opencode", "providers"],
    "agy": ["agy"],
    "agy-auth": ["agy", "login"],
}


def validate_ws_origin(origin: str | None, allowed_origins: list[str]) -> bool:
    """Validate WebSocket Origin header against the configured CORS allowlist."""
    if origin is None or not origin.strip():
        return True
    normalized = origin.strip().rstrip("/")
    allowed = {entry.strip().rstrip("/") for entry in allowed_origins if entry.strip()}
    if "*" in allowed:
        return True
    return normalized in allowed


def resolve_command(cmd: str) -> list[str]:
    """Resolve an allowlisted terminal command without arbitrary flag injection."""
    if cmd not in ALLOWED_COMMANDS:
        raise ValueError(f"Unknown or disallowed terminal command: {cmd!r}")
    return list(ALLOWED_COMMANDS[cmd])


def clamp_dimensions(rows: int, cols: int) -> tuple[int, int]:
    """Clamp PTY rows and columns to safe bounded ranges."""
    return max(1, min(rows, MAX_ROWS)), max(1, min(cols, MAX_COLS))


def sanitize_prompt(prompt: str | None) -> str | None:
    """Strip null bytes and bound interactive AI prompt length."""
    if prompt is None:
        return None
    cleaned = prompt.replace("\0", "")[:MAX_PROMPT_LENGTH]
    return cleaned or None


def resolve_safe_cwd(
    cwd: str | None,
    project_id: int | None,
    workspace_root: Path,
    project_local_paths: list[str],
    selected_project_path: str | None = None,
) -> str:
    """Validate explicit cwd against workspace_root / registered projects, or pick safe default."""
    ws_root = workspace_root.expanduser().resolve()
    allowed_roots: list[Path] = [ws_root]
    for raw_path in project_local_paths:
        try:
            allowed_roots.append(Path(raw_path).expanduser().resolve())
        except OSError:
            continue

    if cwd is not None:
        if "\0" in cwd or "\n" in cwd or "\r" in cwd:
            raise ValueError("Invalid characters in working directory")
        try:
            resolved_cwd = Path(cwd).expanduser().resolve()
        except OSError as exc:
            raise ValueError("Invalid working directory") from exc
        if not resolved_cwd.is_dir():
            raise ValueError("Working directory does not exist")
        if not any(
            resolved_cwd == root or resolved_cwd.is_relative_to(root)
            for root in allowed_roots
        ):
            raise ValueError("Working directory is outside allowed project or workspace roots")
        return str(resolved_cwd)

    if selected_project_path:
        resolved_selected = Path(selected_project_path).expanduser().resolve()
        if resolved_selected.is_dir():
            return str(resolved_selected)

    if project_id is not None:
        cloned_dir = ws_root / str(project_id)
        if cloned_dir.is_dir():
            return str(cloned_dir)

    return str(ws_root) if ws_root.is_dir() else os.getcwd()


@router.websocket("/terminal/ws")
async def terminal_websocket(
    websocket: WebSocket,
    cmd: str = Query(default="bash"),
    project_id: Optional[int] = Query(default=None),
    cwd: Optional[str] = Query(default=None),
    rows: int = Query(default=24),
    cols: int = Query(default=80),
    prompt: Optional[str] = Query(default=None),
) -> None:
    origin = websocket.headers.get("origin")
    if not validate_ws_origin(origin, settings.cors_origin_list):
        logger.warning("Rejected terminal WebSocket from disallowed origin: %s", origin)
        await websocket.close(code=WS_POLICY_VIOLATION, reason="Origin not allowed")
        return

    await websocket.accept()

    try:
        command = resolve_command(cmd)
    except ValueError as exc:
        await websocket.send_text(f"\r\n[Policy Violation] {exc}\r\n")
        await websocket.close(code=WS_POLICY_VIOLATION, reason=str(exc))
        return

    registered_paths: list[str] = []
    selected_project_path: str | None = None
    if cwd is not None or project_id is not None:
        from app.db.session import SessionLocal

        with SessionLocal() as db:
            if cwd is not None:
                registered_paths = [
                    p
                    for p in db.scalars(
                        select(Project.local_path).where(Project.local_path.is_not(None))
                    ).all()
                    if p
                ]
            if project_id is not None:
                project = project_service.get_project(db, project_id)
                if project and project.local_path:
                    selected_project_path = project.local_path

    try:
        target_cwd = resolve_safe_cwd(
            cwd=cwd,
            project_id=project_id,
            workspace_root=settings.workspace_root,
            project_local_paths=registered_paths,
            selected_project_path=selected_project_path,
        )
    except ValueError as exc:
        await websocket.send_text(f"\r\n[Policy Violation] {exc}\r\n")
        await websocket.close(code=WS_POLICY_VIOLATION, reason=str(exc))
        return

    rows, cols = clamp_dimensions(rows, cols)
    clean_prompt = sanitize_prompt(prompt)

    # Find full path of binary if not absolute
    binary_name = command[0]
    if not os.path.isabs(binary_name):
        home = os.path.expanduser("~")
        candidates = [
            os.path.join(home, ".opencode", "bin", binary_name),
            os.path.join(home, ".local", "bin", binary_name),
            f"/usr/local/bin/{binary_name}",
            f"/usr/bin/{binary_name}",
            f"/bin/{binary_name}",
        ]
        for candidate in candidates:
            if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
                command[0] = candidate
                break

    # If prompt was provided for AI CLIs, append interactive prompt argument
    # Must check after path resolution since command[0] may now be an absolute path
    resolved_name = os.path.basename(command[0])
    if clean_prompt and resolved_name == "opencode":
        command = [command[0], "-i", clean_prompt]
    elif clean_prompt and resolved_name == "agy":
        command = [command[0], "-i", clean_prompt]

    loop = asyncio.get_event_loop()
    queue: asyncio.Queue[bytes] = asyncio.Queue()

    def on_output(data: bytes) -> None:
        loop.call_soon_threadsafe(queue.put_nowait, data)

    def on_exit(code: int) -> None:
        loop.call_soon_threadsafe(queue.put_nowait, b"\r\n[Process completed]\r\n")

    session = PTYSession(command=command, cwd=target_cwd, rows=rows, cols=cols)

    try:
        session.start(on_output=on_output, on_exit=on_exit)
    except Exception as exc:
        logger.exception("Failed to start PTY session: %s", exc)
        await websocket.send_text(f"\r\nFailed to start {command[0]}: {exc}\r\n")
        await websocket.close()
        return

    # Coroutine to forward PTY output to WebSocket
    async def forward_output() -> None:
        try:
            while session.is_running:
                data = await queue.get()
                await websocket.send_bytes(data)
        except Exception:
            pass

    output_task = asyncio.create_task(forward_output())

    try:
        while True:
            message = await websocket.receive()
            if "bytes" in message and message["bytes"]:
                session.write(message["bytes"])
            elif "text" in message and message["text"]:
                text_data = message["text"]
                # Check for control messages
                if text_data.startswith("{") and text_data.endswith("}"):
                    try:
                        payload = json.loads(text_data)
                        msg_type = payload.get("type")
                        if msg_type == "resize":
                            r, c = clamp_dimensions(
                                int(payload.get("rows", 24)),
                                int(payload.get("cols", 80)),
                            )
                            session.resize(r, c)
                            continue
                        elif msg_type == "input":
                            session.write(payload.get("data", "").encode())
                            continue
                    except Exception:
                        pass
                session.write(text_data.encode())
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.debug("Terminal WebSocket closed: %s", exc)
    finally:
        output_task.cancel()
        session.close()
