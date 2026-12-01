"""Project creation, listing and deletion.

Validation of local paths and repository URLs happens here (in addition
to the robust checks inside the engine's source resolver) so bad input is
rejected with a clear API error before any scan is scheduled.
"""

from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.enums import SourceKind
from app.models.project import Project
from app.schemas.project import ProjectCreate, ProjectRead
from engine.core.errors import SourceNotFoundError, UnsupportedSourceError
from engine.core.source import validate_local_path, validate_repo_url


def create_project(db: Session, payload: ProjectCreate) -> Project:
    if payload.source_type is SourceKind.LOCAL:
        _validate_local_path(payload.local_path)
    else:
        _validate_repo_url(payload.repo_url)

    project = Project(
        name=payload.name.strip(),
        description=payload.description,
        source_type=payload.source_type.value,
        local_path=payload.local_path.strip() if payload.local_path else None,
        repo_url=payload.repo_url.strip() if payload.repo_url else None,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


def _validate_local_path(path: str) -> None:
    try:
        validate_local_path(path)
    except (UnsupportedSourceError, SourceNotFoundError) as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc


def _validate_repo_url(url: str) -> None:
    try:
        validate_repo_url(url)
    except UnsupportedSourceError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc


def list_projects(db: Session) -> list[ProjectRead]:
    projects = db.scalars(select(Project).order_by(Project.created_at.desc())).all()
    return [
        ProjectRead.from_model(
            project,
            scan_count=len(project.scans),
            last_scan=project.scans[0] if project.scans else None,
        )
        for project in projects
    ]


def get_project(db: Session, project_id: int) -> Project | None:
    return db.scalars(
        select(Project).where(Project.id == project_id).options(selectinload(Project.scans))
    ).first()


def delete_project(db: Session, project_id: int) -> bool:
    project = db.get(Project, project_id)
    if project is None:
        return False

    from app.models.finding import Finding
    from app.models.risk_assessment import RiskAssessment
    from app.models.scan import Scan

    # Cascade delete all risk assessments, findings, and scans belonging to this project
    scans = db.query(Scan).filter(Scan.project_id == project_id).all()
    scan_ids = [s.id for s in scans]
    if scan_ids:
        db.query(RiskAssessment).filter(RiskAssessment.scan_id.in_(scan_ids)).delete(synchronize_session=False)
        db.query(Finding).filter(Finding.scan_id.in_(scan_ids)).delete(synchronize_session=False)
        db.query(Scan).filter(Scan.id.in_(scan_ids)).delete(synchronize_session=False)

    db.delete(project)
    db.commit()
    return True

