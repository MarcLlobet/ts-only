#!/bin/sh
# The packed CLI on whichever Node.js and git are first on PATH, as a user gets
# it: installed from the tarball into a throwaway project, then run command by
# command. The Compatibility workflow runs it on each system, Node.js and git it
# checks: `sh e2e/node/check.sh path/to/ts-only-x.y.z.tgz`. Without a path it
# packs the CLI built in dist/ (pnpm test:package).
set -eu

work=$(mktemp -d)
# Git Bash on Windows: npm needs C:/... rather than /c/..., which `pwd -W` gives.
absolute() { (cd "$1" && (pwd -W 2>/dev/null || pwd)); }
if [ $# -eq 0 ]; then
  where=$(absolute "$work")
  tarball=$where/$(npm pack --silent --pack-destination "$where")
else
  tarball=$(absolute "$(dirname "$1")")/$(basename "$1")
fi

dir=$work/app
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
  code=0
  "$@" > "$work/output.txt" 2>&1 || code=$?
  echo "$code"
}

fail() {
  echo "node $(node --version), $(git --version): $*" >&2
  cat "$work/output.txt" >&2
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
  grep -qF -- "$1" "$work/output.txt" || fail "expected the output to include: $1"
}

echo "node $(node --version), $(git --version)"

expect 1 npx ts-only
printed "src/legacy.js → legacy.ts"
expect 2 npx ts-only missing

expect 0 npx ts-only --help
printed "--init"
expect 0 npx ts-only --version

# What the package exports for ESLint (loading it needs no ESLint).
expect 0 node --input-type=module -e 'import tsOnly from "ts-only/eslint"; console.log("rules:" + Object.keys(tsOnly.rules))'
printed "rules:no-javascript-files"
expect 2 npx ts-only --verbose
printed "--verbose is not an option"

expect 0 npx ts-only --install-skill --dir agents
[ -f agents/ts-only/SKILL.md ] || fail "--install-skill did not install agents/ts-only/SKILL.md"

# --init lists the JavaScript, so the check passes.
expect 0 npx ts-only --init
expect 0 npx ts-only

echo "ok"
