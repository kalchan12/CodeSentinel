"""The vertical slice: project -> scan job -> background task -> findings -> risk."""

from __future__ import annotations

from pathlib import Path

import pytest
from httpx import AsyncClient

from engine.core.errors import AnalysisError
from tests.conftest import requires_infrastructure


@requires_infrastructure
async def test_full_scan_flow(
    client: AsyncClient,
    sample_project_dir: Path,
    clean_db,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Prevent ASGI BackgroundTasks from executing inline during POST /scans so
    # we can verify the initial pending state and run the task explicitly once.
    monkeypatch.setattr("fastapi.BackgroundTasks.add_task", lambda *a, **kw: None)

    project = (
        await client.post(
            "/api/projects",
            json={"name": "Slice", "source_type": "local", "local_path": str(sample_project_dir)},
        )
    ).json()

    created = await client.post(f"/api/projects/{project['id']}/scans", json={})
    assert created.status_code == 201, created.text
    scan = created.json()
    assert scan["status"] == "pending"
    scan_id = scan["id"]

    # Run the background task synchronously in tests.
    from app.tasks import run_scan

    run_scan(scan_id)

    status = (await client.get(f"/api/scans/{scan_id}")).json()
    assert status["status"] == "completed", status
    assert status["progress"] == 100.0
    assert status["findings_count"] > 0

    findings = (await client.get(f"/api/scans/{scan_id}/findings")).json()
    assert findings["total"] == status["findings_count"]
    assert findings["items"]

    # Severity filter reflects the mock findings.
    filtered = (await client.get(f"/api/scans/{scan_id}/findings?severity=high")).json()
    assert filtered["total"] > 0
    assert all(item["severity"] == "high" for item in filtered["items"])

    wrong_category = (await client.get(f"/api/scans/{scan_id}/findings?category=secretss")).json()
    secrets_category = (await client.get(f"/api/scans/{scan_id}/findings?category=secrets")).json()
    assert wrong_category["total"] == 0
    assert secrets_category["total"] > 0

    assessment = (await client.get(f"/api/scans/{scan_id}/assessment")).json()
    assert assessment["overall_score"] > 0
    assert assessment["overall_level"] in {"low", "medium", "high", "critical"}
    assert assessment["top_priorities"]
    assert assessment["rationale"]

    # Scan history on the project.
    scans = (await client.get(f"/api/projects/{project['id']}/scans")).json()
    assert len(scans) == 1
    assert scans[0]["id"] == scan_id


@requires_infrastructure
async def test_scan_failure_is_reported(
    client: AsyncClient,
    tmp_path: Path,
    clean_db,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr("fastapi.BackgroundTasks.add_task", lambda *a, **kw: None)

    project_dir = tmp_path / "vanishing"
    project_dir.mkdir()
    project = (
        await client.post(
            "/api/projects",
            json={"name": "Vanishing", "source_type": "local", "local_path": str(project_dir)},
        )
    ).json()

    project_dir.rmdir()  # source disappears before analysis

    scan = (await client.post(f"/api/projects/{project['id']}/scans", json={})).json()

    from app.tasks import run_scan

    with pytest.raises(AnalysisError):
        run_scan(scan["id"])  # synchronous execution; failure is persisted and re-raised

    status = (await client.get(f"/api/scans/{scan['id']}")).json()
    assert status["status"] == "failed"
    assert status["error_message"]


@requires_infrastructure
async def test_assessment_missing_while_running(
    client: AsyncClient,
    sample_project_dir: Path,
    clean_db,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr("fastapi.BackgroundTasks.add_task", lambda *a, **kw: None)

    project = (
        await client.post(
            "/api/projects",
            json={"name": "P", "source_type": "local", "local_path": str(sample_project_dir)},
        )
    ).json()
    scan = (await client.post(f"/api/projects/{project['id']}/scans", json={})).json()
    before = await client.get(f"/api/scans/{scan['id']}/assessment")
    assert before.status_code == 404
