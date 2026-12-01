#!/usr/bin/env bash
# One-time Zero-Docker development setup: Python virtualenv + npm workspaces.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -d .venv ]; then
  python3 -m venv .venv
fi

.venv/bin/pip install --upgrade pip
.venv/bin/pip install -e ".[dev]"
npm install

echo
echo "Setup complete (Zero-Docker SQLite + FastAPI BackgroundTasks)."
echo "  Next:   (optional) create .env to override defaults — see docs/environment.md"
echo "  Dev:    ./scripts/dev.sh      (starts FastAPI backend on :8000 + Tauri/Next.js desktop)"
echo "  Tests:  .venv/bin/pytest      (or ./scripts/test.sh)"
echo "After starting dev, open http://localhost:3000 and http://localhost:8000/api/health"
