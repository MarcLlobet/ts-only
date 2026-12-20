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
echo '{"name":"fixture","private":true}' > package.json
echo 'node_modules/' > .gitignore
mkdir src
echo 'export const answer: number = 42;' > src/index.ts
echo 'module.exports = 42;' > src/legacy.js
npm install --silent --no-save "$tarball"
# ts-only reads what git tracks, so the files are added; nothing needs committing.
git add -A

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
printed "--init"
expect 0 npx ts-only --version

# What the package exports: the check, and the ESLint rule (which needs no ESLint to load).
expect 0 node --input-type=module -e 'import { findJavaScript } from "ts-only"; import plugin from "ts-only/eslint"; console.log(findJavaScript().join(), Object.keys(plugin.rules).join())'
printed "src/legacy.js no-javascript-files"
expect 2 npx ts-only --verbose
printed "--verbose is not an option"

expect 0 npx ts-only --install-skill --dir agents
[ -f agents/ts-only/SKILL.md ] || fail "--install-skill did not install agents/ts-only/SKILL.md"

# --init lists the JavaScript, so the check passes.
expect 0 npx ts-only --init
expect 0 npx ts-only

echo "ok"
