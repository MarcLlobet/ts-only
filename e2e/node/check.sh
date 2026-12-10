#!/bin/sh
# The packed CLI on whichever Node.js and git are first on PATH, as a user gets
# it: installed from the tarball into a throwaway project, then run command by
# command. The Compatibility workflow runs it on each system, Node.js and git it
# checks: `sh e2e/node/check.sh path/to/ts-only-x.y.z.tgz`.
set -eu

# Git Bash on Windows: npm needs C:/... rather than /c/..., which `pwd -W` gives.
absolute() { (cd "$1" && (pwd -W 2>/dev/null || pwd)); }
tarball=$(absolute "$(dirname "$1")")/$(basename "$1")

dir=$(mktemp -d)/app
mkdir -p "$dir"
cd "$dir"

git init -q
# Named main whatever this git's default is (init.defaultBranch needs git 2.28).
git symbolic-ref HEAD refs/heads/main
git config user.name "ts-only check"
git config user.email "check@example.com"
echo '{"name":"fixture","private":true}' > package.json
echo 'node_modules/' > .gitignore
mkdir src
echo 'export const answer: number = 42;' > src/index.ts
echo 'module.exports = 42;' > src/legacy.js
npm install --silent --no-save "$tarball"
git add -A
git commit -q -m "start"

# Runs the command, keeping what it printed in output.txt, and prints only its exit code.
status() {
  set +e
  "$@" > "$dir/../output.txt" 2>&1
  code=$?
  set -e
  echo "$code"
}

fail() {
  echo "node $(node --version), $(git --version): $*" >&2
  cat "$dir/../output.txt" >&2
  exit 1
}

expect() {
  want=$1
  shift
  got=$(status "$@")
  [ "$got" = "$want" ] || fail "'$*' exited with $got, expected $want"
}

# Fails unless the last command printed this (a fixed string).
printed() {
  grep -qF -- "$1" "$dir/../output.txt" || fail "expected the output to include: $1"
}

echo "node $(node --version), $(git --version)"

expect 1 npx ts-only
printed "src/legacy.js"
expect 2 npx ts-only missing

expect 0 npx ts-only --help
printed "--migrate"
expect 0 npx ts-only --version
expect 2 npx ts-only --verbose
printed "--verbose is not an option"

expect 0 npx ts-only --install-skill --dir agents
[ -f agents/ts-only/SKILL.md ] || fail "--install-skill did not install agents/ts-only/SKILL.md"

# --init lists the JavaScript, so the check passes.
expect 0 npx ts-only --init
expect 0 npx ts-only

# --migrate renames it in place, staged, and removes its now-unused line.
expect 0 npx ts-only --migrate
printed "Renamed 1 JavaScript file to TypeScript, staged as renames."
[ -f src/legacy.ts ] || fail "--migrate did not create src/legacy.ts"
[ ! -e src/legacy.js ] || fail "--migrate left src/legacy.js"
git diff --cached --name-status -M | grep -q "^R[0-9]*	src/legacy.js	src/legacy.ts$" \
  || fail "--migrate did not stage the rename"
[ ! -e .tsonlyignore ] || fail "--migrate left a .tsonlyignore with no pattern in it"
expect 0 npx ts-only

echo "ok"
