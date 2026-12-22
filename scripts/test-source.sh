#!/usr/bin/env bash
# Runs the tests of src/ the way the compatibility jobs do: in a copy of the
# repository with nothing installed. A test that needs a dependency fails here,
# on your machine, instead of in the Windows and git 2.0 jobs.
set -euo pipefail

# A git hook exports GIT_DIR and friends, which would point git at this repository.
for name in $(env | sed -n 's/^\(GIT_[^=]*\)=.*/\1/p'); do unset "$name"; done

copy=$(mktemp -d)
trap 'rm -rf "$copy"' EXIT

# What git tracks and what is new, but not node_modules or dist.
git ls-files -z --cached --others --exclude-standard |
  while IFS= read -r -d '' file; do
    [ -e "$file" ] || continue
    mkdir -p "$copy/$(dirname "$file")"
    cp "$file" "$copy/$file"
  done

cd "$copy"
git init -q
git add -A
node --test src/*.test.ts
