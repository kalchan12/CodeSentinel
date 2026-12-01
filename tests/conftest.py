"""Pytest configuration.

Integration tests run locally against a temporary SQLite database (Zero-Docker);
unit and security tests do not require any database setup. ``CODESENTINEL_*``
variables for the test environment are forced here (before any app import) so a
developer's local ``~/.codesentinel`` database is never touched.
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest

_TEST_DATA_DIR = Path("/tmp/codesentinel-test-data")
_TEST_DATA_DIR.mkdir(parents=True, exist_ok=True)

os.environ["CODESENTINEL_DATA_DIR"] = str(_TEST_DATA_DIR)
os.environ["CODESENTINEL_DATABASE_URL"] = os.environ.get(
    "CODESENTINEL_TEST_DATABASE_URL",
    f"sqlite:///{_TEST_DATA_DIR / 'test.db'}",
)
os.environ["CODESENTINEL_ENABLED_ANALYZERS"] = os.environ.get(
    "CODESENTINEL_TEST_ENABLED_ANALYZERS",
    "mock",
)

#: Marker decorator for API integration tests (Zero-Docker SQLite; never skipped).
requires_infrastructure = pytest.mark.integration


@pytest.fixture(scope="session")
def db_engine():
    """SQLite engine with all tables created for the test session."""
    from app.db.base import Base
    from app.db.session import engine

    Base.metadata.create_all(engine)
    yield engine
    Base.metadata.drop_all(engine)


@pytest.fixture
def clean_db(db_engine):
    """Delete all rows in FK-safe order before each test."""
    from app.db.base import Base

    with db_engine.begin() as conn:
        for table in reversed(Base.metadata.sorted_tables):
            conn.execute(table.delete())


@pytest.fixture
def db_session(clean_db):
    """Provide a clean SQLAlchemy session for integration tests."""
    from app.db.session import SessionLocal

    with SessionLocal() as session:
        yield session


@pytest.fixture
async def client(db_engine):
    """In-process ASGI test client for the FastAPI app."""
    from app.main import create_app
    from httpx import ASGITransport, AsyncClient

    transport = ASGITransport(app=create_app())
    async with AsyncClient(transport=transport, base_url="http://testserver") as c:
        yield c


@pytest.fixture(scope="session")
def sample_project_dir(tmp_path_factory):
    """A small repo with known issues for the mock analyzer."""
    root = tmp_path_factory.mktemp("sample_project")
    (root / "app.py").write_text(
        "import os\n"
        'API_PASSWORD = "sup3r-secret-value"\n'
        'DB_TOKEN = "another-leak"\n'
        'result = eval(os.environ.get("QUERY", "1"))\n'
    )
    (root / "config.yml").write_text("debug: true\n")
    (root / "healthy.py").write_text("def f():\n    return 42\n")
    return root
