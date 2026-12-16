#!/bin/sh
set -eu
pipx install "pre-commit==$(node e2e/lib/versions.ts pre-commit)"
