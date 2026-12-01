"""Resolves a ProjectSource into a local directory ready for analysis.

Local-first guarantee: GitHub URLs are cloned once into the managed
workspace (``<data_dir>/workspace/<project_id>``) and afterwards analysed
exactly like local projects. Nothing is ever uploaded; only targeted,
contextual content is sent to AI providers when explicitly enabled.
"""

from __future__ import annotations

import ipaddress
import logging
import re
import socket
import subprocess
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

from engine.core.errors import SourceNotFoundError, SourceResolutionError, UnsupportedSourceError
from engine.models.source import ProjectSource

logger = logging.getLogger(__name__)

_FORBIDDEN_EXACT_PATHS = (Path("/"),)
_FORBIDDEN_SYSTEM_PREFIXES = (
    Path("/etc"),
    Path("/proc"),
    Path("/sys"),
    Path("/dev"),
    Path("/boot"),
)
_LOCALHOST_NAMES = frozenset({
    "localhost",
    "localhost.localdomain",
    "ip6-localhost",
    "ip6-loopback",
})


def _is_disallowed_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    """Return True if an IP address targets loopback, private, link-local, or reserved space."""
    if (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    ):
        return True
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        return _is_disallowed_ip(ip.ipv4_mapped)
    return False


def validate_local_path(local_path: str) -> Path:
    """Validate and resolve a local project directory path."""
    if "\n" in local_path or "\r" in local_path or "\0" in local_path:
        raise UnsupportedSourceError("invalid characters in path")
    resolved = Path(local_path).expanduser().resolve()
    if resolved in _FORBIDDEN_EXACT_PATHS or any(
        resolved == prefix or resolved.is_relative_to(prefix)
        for prefix in _FORBIDDEN_SYSTEM_PREFIXES
    ):
        raise UnsupportedSourceError(f"local path points to forbidden system directory: {resolved}")
    if not resolved.exists():
        raise SourceNotFoundError(f"path does not exist: {local_path}")
    if not resolved.is_dir():
        raise UnsupportedSourceError(f"path is not a directory: {local_path}")
    return resolved


def validate_repo_url(repo_url: str) -> str:
    """Validate a remote repository URL against scheme, flag-injection, and SSRF rules."""
    url = repo_url.strip()
    if not url or "\n" in url or "\r" in url or "\0" in url or " " in url:
        raise UnsupportedSourceError("invalid characters in url")
    if url.startswith("-"):
        raise UnsupportedSourceError("repository URL must not start with '-'")

    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise UnsupportedSourceError(
            f"only http(s) repository URLs are supported, got scheme {parsed.scheme!r}"
        )
    hostname = (parsed.hostname or "").lower().rstrip(".")
    if not parsed.netloc or not hostname:
        raise UnsupportedSourceError(f"repo_url must include a valid host: {url}")

    if (
        hostname in _LOCALHOST_NAMES
        or hostname.endswith(".localhost")
        or hostname.endswith(".local")
        or hostname.endswith(".internal")
    ):
        raise UnsupportedSourceError(f"repo_url targets disallowed local/internal host: {hostname}")

    try:
        ip_literal = ipaddress.ip_address(hostname)
    except ValueError:
        ip_literal = None

    if ip_literal is not None:
        if _is_disallowed_ip(ip_literal):
            raise UnsupportedSourceError(f"repo_url targets disallowed IP range: {hostname}")
    else:
        try:
            addr_infos = socket.getaddrinfo(hostname, None)
        except socket.gaierror:
            addr_infos = []
        for info in addr_infos:
            raw_addr = info[4][0].split("%", 1)[0]
            try:
                resolved_ip = ipaddress.ip_address(raw_addr)
            except ValueError:
                continue
            if _is_disallowed_ip(resolved_ip):
                raise UnsupportedSourceError(
                    f"repo_url host {hostname!r} resolves to disallowed IP range: {raw_addr}"
                )

    return url


@dataclass(frozen=True)
class ResolvedProjectSource:
    """A successfully resolved, locally-available source tree."""

    path: Path
    source: ProjectSource
    is_git_repo: bool = False


class ProjectSourceResolver:
    """Turns a ProjectSource descriptor into a local directory."""

    GIT_URL_PATTERNS = (re.compile(r"^https?://"),)

    def __init__(self, workspace_root: Path) -> None:
        self.workspace_root = workspace_root

    def resolve(self, source: ProjectSource, project_id: int) -> ResolvedProjectSource:
        if source.type.value == "local":
            return self._resolve_local(source)
        return self._resolve_remote(source, project_id)

    def _resolve_local(self, source: ProjectSource) -> ResolvedProjectSource:
        assert source.local_path is not None  # guaranteed by the model validator
        path = validate_local_path(source.local_path)
        is_git = (path / ".git").exists()
        logger.info("resolved local source %s (git=%s)", path, is_git)
        return ResolvedProjectSource(path=path, source=source, is_git_repo=is_git)

    def _resolve_remote(self, source: ProjectSource, project_id: int) -> ResolvedProjectSource:
        assert source.repo_url is not None
        url = validate_repo_url(source.repo_url)
        dest = self.workspace_root / str(project_id)
        if (dest / ".git").exists():
            logger.info("repository already cloned at %s", dest)
            return ResolvedProjectSource(path=dest, source=source, is_git_repo=True)

        self.workspace_root.mkdir(parents=True, exist_ok=True)
        logger.info("cloning %s into %s (shallow)", url, dest)
        try:
            subprocess.run(
                [
                    "git",
                    "-c",
                    "protocol.ext.allow=never",
                    "clone",
                    "--depth",
                    "1",
                    "--",
                    url,
                    str(dest),
                ],
                check=True,
                capture_output=True,
                timeout=300,
            )
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as exc:
            raise SourceResolutionError(f"failed to clone {url}: {exc}") from exc
        return ResolvedProjectSource(path=dest, source=source, is_git_repo=True)
