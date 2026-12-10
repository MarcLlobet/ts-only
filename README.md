# ts-only

**TypeScript-only projects, zero JS allowed!**

[![CI](https://github.com/MarcLlobet/ts-only/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MarcLlobet/ts-only/actions/workflows/ci.yml)
[![E2E](https://github.com/MarcLlobet/ts-only/actions/workflows/e2e.yml/badge.svg?branch=main)](https://github.com/MarcLlobet/ts-only/actions/workflows/e2e.yml)
[![npm](https://img.shields.io/npm/v/ts-only)](https://www.npmjs.com/package/ts-only)
[![Node](https://img.shields.io/node/v/ts-only)](https://www.npmjs.com/package/ts-only)
[![Package size](https://img.shields.io/endpoint?url=https%3A%2F%2Fmarcllobet.github.io%2Fts-only%2Fsize%2Ftotal.json)](https://marcllobet.github.io/ts-only/docs/reference/size/)
[![CLI size, gzipped](https://img.shields.io/endpoint?url=https%3A%2F%2Fmarcllobet.github.io%2Fts-only%2Fsize%2Fcli.json)](https://marcllobet.github.io/ts-only/docs/reference/size/)
[![License](https://img.shields.io/npm/l/ts-only)](https://www.npmjs.com/package/ts-only)

[Documentation](https://marcllobet.github.io/ts-only/docs/) · [Live demo](https://marcllobet.github.io/ts-only/#demo)

Using an AI coding agent? See [Use with AI agents](https://marcllobet.github.io/ts-only/docs/guide/ai-agents/) for a skill and `llms.txt`.

ts-only fails when a JavaScript file (`.js`, `.jsx`, `.mjs`, `.cjs`) appears in your repository, and tells you how to fix it:

```
$ npx ts-only
🚨 2 JavaScript files found:
  src/legacy.js: Rename it to legacy.ts, or add it to .tsonlyignore if it has to stay JavaScript.
  vite.config.mjs: Rename it to vite.config.mts, or add it to .tsonlyignore if it has to stay JavaScript.
```

It only checks files tracked by git, so `node_modules`, build output and anything else you don't commit never counts.

## Works with

- **CI:** GitHub Actions, GitLab CI, CircleCI, Bitbucket Pipelines, Azure Pipelines, Jenkins.
- **Git hooks:** Husky, lint-staged, Lefthook, simple-git-hooks, pre-commit.
- **Package managers:** npm, pnpm, Yarn, Bun.

Each one is tested, most of them by running the real tool. The [compatibility page](https://marcllobet.github.io/ts-only/docs/reference/compatibility/) says how every tool is verified, and the E2E badge above shows the latest run.

## In GitHub Actions

Add `.github/workflows/ts-only.yml`:

```yaml
name: ts-only

on:
  pull_request:
  push:
    branches: [main]

jobs:
  ts-only:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: MarcLlobet/ts-only@v2
```

Each JavaScript file gets an annotation on the pull request with the fix, and the job summary lists them all. To block merges, add `ts-only` as a required status check in **Settings → Rules → Rulesets**.

To check only part of a repository, such as the packages of a monorepo, pass folders or files, one per line:

```yaml
- uses: MarcLlobet/ts-only@v2
  with:
    path: |
      apps/web
      packages/ui
```

For a supply-chain-safe setup, pin the action to a commit SHA (`MarcLlobet/ts-only@<sha> # v2`) and let Dependabot update it.

The step's outputs are `count` (number of JavaScript files) and `files` (a JSON array with their paths).

## With npm

```sh
npx ts-only                # the whole repository
npx ts-only apps/web packages/ui   # several folders
npx ts-only src/app.js             # a single file
npx ts-only --init                 # adopt it in a codebase that already has JavaScript
```

It exits with `1` when it finds JavaScript files, `0` when there are none, and `2` when it can't run (the path doesn't exist, or it isn't inside a git repository).

To use it in your project:

```sh
npm install --save-dev ts-only
```

```json
{
  "scripts": {
    "check:ts-only": "ts-only"
  }
}
```

**Action or npm?** Use the Action in CI: it annotates the pull request and needs no install. Use the npm package for the local check and the pre-commit hook. You don't need both in the same CI job.

**Before every commit**, with [Husky](https://typicode.github.io/husky/):

```sh
echo "npx ts-only" >> .husky/pre-commit
```

**In any other CI** (GitLab, CircleCI, Bitbucket…), run `npx ts-only` as a step.

## .tsonlyignore

Files that have to stay JavaScript go in a `.tsonlyignore` file. It works exactly like `.gitignore`: same patterns, `!` to re-include, and you can put one in any folder.

```gitignore
# Generated or vendored code
public/vendor/

# Config files that tools still require as JavaScript
*.config.cjs

# Everything in legacy/ except the file that is already being migrated
legacy/*
!legacy/router.js
```

**Migrating a JavaScript codebase?** `npx ts-only --init` writes a `.tsonlyignore` with every JavaScript file there is today. Delete lines as you convert them: a line that matches no JavaScript file is reported as an error, so the list stays honest. New JavaScript files will fail from day one.
