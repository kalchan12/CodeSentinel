#!/usr/bin/env bash
# Run the Python test suite (unit + integration + security).
# Integration tests run locally against a temporary SQLite database (Zero-Docker).
set -euo pipefail
cd "$(dirname "$0")/.."

.venv/bin/pytest "$@"
