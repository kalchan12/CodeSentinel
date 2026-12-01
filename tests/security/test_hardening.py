"""Security regression tests for Phase 3 hardening (SEC-01 through SEC-07)."""

from __future__ import annotations

import asyncio
import json
import socket
import subprocess
from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.api.routes.reports import render_report_html, sanitize_filename_slug
from app.api.routes.terminal import (
    ALLOWED_COMMANDS,
    MAX_COLS,
    MAX_PROMPT_LENGTH,
    MAX_ROWS,
    WS_POLICY_VIOLATION,
    clamp_dimensions,
    resolve_command,
    resolve_safe_cwd,
    sanitize_prompt,
    terminal_websocket,
    validate_ws_origin,
)
from app.models.enums import FindingStatus
from app.models.finding import Finding
from app.schemas.finding import FindingRead, FindingStatusUpdate
from app.schemas.report import ComplianceStatus, ReportSummary
from engine.core.errors import UnsupportedSourceError
from engine.core.source import ProjectSourceResolver, validate_local_path, validate_repo_url
from engine.models.source import ProjectSource, SourceType

# ---------------------------------------------------------------------------
# SEC-01: Terminal WebSocket hardening
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("cmd", list(ALLOWED_COMMANDS.keys()))
def test_terminal_allows_known_commands(cmd: str) -> None:
    resolved = resolve_command(cmd)
    assert resolved == ALLOWED_COMMANDS[cmd]


@pytest.mark.parametrize(
    "bad_cmd",
    [
        "",
        "bash -c id",
        "sh -c 'cat /etc/passwd'",
        "opencode --malicious-flag",
        "python3 -c 'import os'",
        "bash; rm -rf /",
        "/bin/bash",
    ],
)
def test_terminal_rejects_arbitrary_or_flagged_commands(bad_cmd: str) -> None:
    with pytest.raises(ValueError):
        resolve_command(bad_cmd)


def test_terminal_origin_validation() -> None:
    allowed = ["http://localhost:3000", "tauri://localhost"]
    assert validate_ws_origin(None, allowed) is True
    assert validate_ws_origin("", allowed) is True
    assert validate_ws_origin("http://localhost:3000", allowed) is True
    assert validate_ws_origin("http://localhost:3000/", allowed) is True
    assert validate_ws_origin("tauri://localhost", allowed) is True
    assert validate_ws_origin("https://evil.example", allowed) is False
    assert validate_ws_origin("http://localhost:3000.evil.com", allowed) is False


def test_terminal_cwd_validation(tmp_path: Path) -> None:
    ws_root = tmp_path / "workspace"
    ws_sub = ws_root / "1"
    ws_sub.mkdir(parents=True)

    proj_dir = tmp_path / "registered-project"
    proj_sub = proj_dir / "src"
    proj_sub.mkdir(parents=True)

    outside_dir = tmp_path / "outside"
    outside_dir.mkdir()

    assert resolve_safe_cwd(str(ws_sub), None, ws_root, []) == str(ws_sub.resolve())
    assert resolve_safe_cwd(str(proj_sub), None, ws_root, [str(proj_dir)]) == str(
        proj_sub.resolve()
    )

    with pytest.raises(ValueError):
        resolve_safe_cwd(str(outside_dir), None, ws_root, [str(proj_dir)])

    with pytest.raises(ValueError):
        resolve_safe_cwd(f"{ws_root}/../outside", None, ws_root, [str(proj_dir)])

    with pytest.raises(ValueError):
        resolve_safe_cwd("/etc", None, ws_root, [str(proj_dir)])

    with pytest.raises(ValueError):
        resolve_safe_cwd(f"{ws_root}\0/evil", None, ws_root, [])


def test_terminal_dimension_clamping_and_prompt_sanitization() -> None:
    assert clamp_dimensions(-5, 0) == (1, 1)
    assert clamp_dimensions(9999, 9999) == (MAX_ROWS, MAX_COLS)
    assert clamp_dimensions(40, 120) == (40, 120)

    long_prompt = "a\0" + ("x" * (MAX_PROMPT_LENGTH + 500))
    sanitized = sanitize_prompt(long_prompt)
    assert sanitized is not None
    assert "\0" not in sanitized
    assert len(sanitized) == MAX_PROMPT_LENGTH


def test_terminal_websocket_rejects_disallowed_origin_cmd_and_cwd(tmp_path: Path) -> None:
    async def _run() -> None:
        # Disallowed origin
        ws_origin = SimpleNamespace(
            headers={"origin": "https://attacker.invalid"},
            accept=AsyncMock(),
            send_text=AsyncMock(),
            close=AsyncMock(),
        )
        await terminal_websocket(ws_origin, cmd="bash")
        ws_origin.accept.assert_not_awaited()
        ws_origin.close.assert_awaited_once()
        assert ws_origin.close.call_args.kwargs["code"] == WS_POLICY_VIOLATION

        # Disallowed cmd with shlex-style flags
        ws_cmd = SimpleNamespace(
            headers={"origin": "http://localhost:3000"},
            accept=AsyncMock(),
            send_text=AsyncMock(),
            close=AsyncMock(),
        )
        await terminal_websocket(ws_cmd, cmd="bash -c id")
        ws_cmd.accept.assert_awaited_once()
        ws_cmd.close.assert_awaited_once()
        assert ws_cmd.close.call_args.kwargs["code"] == WS_POLICY_VIOLATION

        # Disallowed cwd outside workspace_root / registered projects
        outside = tmp_path / "forbidden_cwd"
        outside.mkdir()
        ws_cwd = SimpleNamespace(
            headers={"origin": "http://localhost:3000"},
            accept=AsyncMock(),
            send_text=AsyncMock(),
            close=AsyncMock(),
        )
        fake_session = MagicMock()
        fake_session.__enter__.return_value = fake_session
        fake_session.__exit__.return_value = None
        fake_session.scalars.return_value.all.return_value = []
        with patch("app.db.session.SessionLocal", return_value=fake_session):
            await terminal_websocket(ws_cwd, cmd="bash", cwd=str(outside))
        ws_cwd.close.assert_awaited_once()
        assert ws_cwd.close.call_args.kwargs["code"] == WS_POLICY_VIOLATION

    asyncio.run(_run())


# ---------------------------------------------------------------------------
# SEC-02: Report HTML escaping & filename sanitization
# ---------------------------------------------------------------------------


def test_report_html_escapes_untrusted_project_name_and_fields() -> None:
    summary = ReportSummary(
        projectName='<script>alert(1)</script> " & \'',
        scanId=42,
        generatedAt=datetime(2026, 12, 1, 10, 0, tzinfo=UTC),
        overallScore=70,
        grade='B-<img src=x onerror=alert(1)>',
        totalFindings=1,
        criticalCount=0,
        highCount=1,
        mediumCount=0,
        lowCount=0,
        compliance=[
            ComplianceStatus(
                framework='<svg onload=alert(1)>',
                score=80,
                status='warning"onclick="alert(1)',
                violations=1,
            )
        ],
    )
    rendered = render_report_html(summary)
    assert "<script>alert(1)</script>" not in rendered
    assert "<svg onload=alert(1)>" not in rendered
    assert "<img src=x" not in rendered
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in rendered
    assert "&lt;svg onload=alert(1)&gt;" in rendered


@pytest.mark.parametrize(
    ("project_name", "expected"),
    [
        ('evil"\r\nX-Injected: true', "evil_x-injected_true"),
        ("../../etc/passwd", "etc_passwd"),
        ("My Cool App!", "my_cool_app"),
        ("!!!", "project"),
        (None, "project"),
    ],
)
def test_report_pdf_filename_slug_sanitized(project_name: str | None, expected: str) -> None:
    slug = sanitize_filename_slug(project_name)
    assert slug == expected
    assert '"' not in slug
    assert "\n" not in slug
    assert "\r" not in slug
    assert "/" not in slug
    assert "\\" not in slug


# ---------------------------------------------------------------------------
# SEC-03: SSRF, git flag injection, and forbidden local roots
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "ssrf_url",
    [
        "http://127.0.0.1/repo.git",
        "http://127.0.1.1:8080/repo.git",
        "http://[::1]/repo.git",
        "http://[::ffff:127.0.0.1]/repo.git",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/internal/repo.git",
        "http://172.16.0.10/internal/repo.git",
        "http://192.168.1.50/internal/repo.git",
        "http://0.0.0.0/repo.git",
        "http://localhost/repo.git",
        "https://sub.localhost/repo.git",
        "https://metadata.internal/repo.git",
    ],
)
def test_source_rejects_ssrf_targets(ssrf_url: str) -> None:
    with pytest.raises(UnsupportedSourceError):
        validate_repo_url(ssrf_url)


def test_source_rejects_dns_resolving_to_private_ip() -> None:
    fake_addr = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 0))]
    with patch("engine.core.source.socket.getaddrinfo", return_value=fake_addr):
        with pytest.raises(UnsupportedSourceError):
            validate_repo_url("https://rebind.attacker.example/repo.git")


@pytest.mark.parametrize(
    "flag_url",
    [
        "-uext::sh -c id",
        "--upload-pack=touch /tmp/pwned",
        "https://github.com/org/repo\n--upload-pack=evil",
        "https://github.com/org/repo --upload-pack=evil",
    ],
)
def test_source_rejects_git_flag_injection(flag_url: str) -> None:
    with pytest.raises(UnsupportedSourceError):
        validate_repo_url(flag_url)


def test_source_git_clone_uses_hardened_flags(tmp_path: Path) -> None:
    resolver = ProjectSourceResolver(tmp_path / "ws")
    source = ProjectSource(type=SourceType.GITHUB, repo_url="https://github.com/acme/repo.git")
    with (
        patch("engine.core.source.socket.getaddrinfo", return_value=[]),
        patch("engine.core.source.subprocess.run") as mock_run,
    ):
        mock_run.return_value = subprocess.CompletedProcess(args=[], returncode=0)
        resolver.resolve(source, project_id=7)
    mock_run.assert_called_once()
    argv = mock_run.call_args.args[0]
    assert argv[:6] == ["git", "-c", "protocol.ext.allow=never", "clone", "--depth", "1"]
    assert argv[6] == "--"
    assert argv[7] == "https://github.com/acme/repo.git"


@pytest.mark.parametrize("forbidden", ["/", "/etc", "/proc", "/sys", "/dev"])
def test_source_rejects_forbidden_system_roots(forbidden: str) -> None:
    if not Path(forbidden).exists():
        pytest.skip(f"{forbidden} not present on platform")
    with pytest.raises(UnsupportedSourceError):
        validate_local_path(forbidden)


# ---------------------------------------------------------------------------
# SEC-04 & SEC-07: Tauri CSP & Finding triage status persistence
# ---------------------------------------------------------------------------


def test_tauri_csp_is_configured_and_restrictive() -> None:
    tauri_conf = Path(__file__).resolve().parents[2] / "apps/desktop/src-tauri/tauri.conf.json"
    data = json.loads(tauri_conf.read_text(encoding="utf-8"))
    csp = data["app"]["security"]["csp"]
    assert isinstance(csp, str) and csp.strip()
    assert "default-src 'self'" in csp
    assert "http://127.0.0.1:8000" in csp
    assert "ws://127.0.0.1:8000" in csp
    assert "fonts.googleapis.com" not in csp


def test_finding_status_enum_schema_and_model_default() -> None:
    assert {s.value for s in FindingStatus} == {
        "open",
        "acknowledged",
        "false_positive",
        "resolved",
    }

    valid = FindingStatusUpdate(status="acknowledged")
    assert valid.status is FindingStatus.ACKNOWLEDGED

    with pytest.raises(ValidationError):
        FindingStatusUpdate(status="invalid_status")

    with pytest.raises(ValidationError):
        FindingStatusUpdate(status="open", extra_field="nope")

    finding = Finding(
        id=uuid4(),
        scan_id=1,
        analyzer="semgrep",
        category="vulnerability",
        severity="high",
        severity_rank=3,
        confidence="high",
        title="Test",
        description="Desc",
        file="app.py",
        created_at=datetime.now(UTC),
    )
    read_model = FindingRead.from_model(finding)
    assert read_model.status == "open"
