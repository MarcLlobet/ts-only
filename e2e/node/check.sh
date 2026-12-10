#!/bin/sh
# The packed CLI on whichever Node.js is first on PATH. The E2E workflow runs it
# once per Node.js version: `sh e2e/node/check.sh path/to/ts-only-x.y.z.tgz`.
# It has to fail on a JavaScript file, pass after --ignore, and report a missing
# path as an error.
set -eu

tarball=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
dir=$(mktemp -d)
cd "$dir"

git init -q
echo '{"name":"fixture","private":true}' > package.json
mkdir src
echo 'export const answer: number = 42;' > src/index.ts
echo 'module.exports = 42;' > src/legacy.js
npm install --silent --no-save "$tarball"
git add -A

# Runs the command and prints only its exit code.
status() {
  set +e
  "$@" > output.txt 2>&1
  code=$?
  set -e
  echo "$code"
}

expect() {
  want=$1
  shift
  got=$(status "$@")
  if [ "$got" != "$want" ]; then
    echo "node $(node --version): '$*' exited with $got, expected $want" >&2
    cat output.txt >&2
    exit 1
  fi
}

echo "node $(node --version)"
expect 1 npx ts-only
expect 0 npx ts-only --ignore
expect 0 npx ts-only
expect 2 npx ts-only missing
echo "ok"
