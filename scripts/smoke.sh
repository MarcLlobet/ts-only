#!/usr/bin/env bash
# Installs the packed tarball into a throwaway project and runs the published
# CLI, so a broken build or a missing file in "files" fails before release.
set -euo pipefail

root=$PWD
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

tarball=$(npm pack --silent --pack-destination "$tmp")

project=$tmp/project
mkdir "$project"
cd "$project"
git init -q
npm init -y --silent > /dev/null
npm install --silent "$tmp/$tarball"
touch legacy.js
git add -A

# Runs the CLI, keeping what it printed in $tmp/output, and prints its exit code.
cli() {
  local code=0
  ./node_modules/.bin/ts-only "$@" > "$tmp/output" 2>&1 || code=$?
  echo "$code"
}
expect() { # expect <what> <wanted exit code> <ts-only arguments...>
  local what=$1 wanted=$2 code
  shift 2
  code=$(cli "$@")
  [ "$code" = "$wanted" ] || { echo "$what: exit $code, wanted $wanted" >&2; cat "$tmp/output" >&2; exit 1; }
}

expect "finds legacy.js" 1
grep -q '✗ legacy\.js → legacy\.ts' "$tmp/output" || { echo "hint missing" >&2; cat "$tmp/output" >&2; exit 1; }
expect "--init succeeds" 0 --init
expect "clean after --init" 0
expect "missing path is an error" 2 missing
echo "✅ Packed CLI works"
cd "$root"
