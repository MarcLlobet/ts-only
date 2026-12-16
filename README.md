<p align="center">
  <img src="https://raw.githubusercontent.com/MarcLlobet/ts-only/main/site/logo.svg" alt="ts-only logo" width="96" height="96" />
</p>

# ts-only

**Keep your repository 100% TypeScript.** ts-only fails the build the moment a JavaScript file sneaks in, and tells you how to fix it.

[![npm](https://img.shields.io/npm/v/ts-only)](https://www.npmjs.com/package/ts-only)
[![CI](https://github.com/MarcLlobet/ts-only/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MarcLlobet/ts-only/actions/workflows/ci.yml)
[![E2E](https://github.com/MarcLlobet/ts-only/actions/workflows/e2e.yml/badge.svg?branch=main)](https://github.com/MarcLlobet/ts-only/actions/workflows/e2e.yml)
[![Package size](https://img.shields.io/endpoint?url=https%3A%2F%2Fmarcllobet.github.io%2Fts-only%2Fsize%2Ftotal.json)](https://marcllobet.github.io/ts-only/docs/reference/size/)
[![License](https://img.shields.io/npm/l/ts-only)](https://www.npmjs.com/package/ts-only)

```
$ npx ts-only
FAIL 2 JavaScript files found

  ✗ src/legacy.js → legacy.ts
  ✗ vite.config.mjs → vite.config.mts

  Rename them, or add them to .tsonlyignore if they have to stay JavaScript.
  Tools only load a TypeScript config with a loader (ESLint needs jiti) or on Node 22.18+.

 Files  2 failed | 40 passed (42)
```

- **One line in CI**, and no configuration.
- **Tells you the fix**, on the file, in the pull request.
- **Only checks what git tracks.** `node_modules` and build output never count.
- **Has an escape hatch** for the files that must stay JavaScript.
- **No npm dependencies.** It only needs Node.js 18+ and git.

[Try it in your browser](https://marcllobet.github.io/ts-only/#demo) · [Documentation](https://marcllobet.github.io/ts-only/docs/)

## Use it

In GitHub Actions, add `.github/workflows/ts-only.yml`:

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

Anywhere else, run `npx ts-only` as a step: it exits with `1` when it finds JavaScript.

Or run it before every commit, from your own machine:

```sh
npm install --save-dev ts-only
npx ts-only
```

It works with GitLab CI, CircleCI, Bitbucket, Azure Pipelines, Jenkins, Husky, lint-staged, Lefthook, simple-git-hooks and pre-commit, and each one is tested. See the [guides for each tool](https://marcllobet.github.io/ts-only/docs/integrations/ci/).

## Already have JavaScript?

```sh
npx ts-only --init
```

This writes a `.tsonlyignore` (it works like `.gitignore`) with every JavaScript file you have today, so the check passes now and fails for any new one. Delete a line when you convert its file; a line that matches nothing is reported, so the list stays honest.

## More

- [Documentation](https://marcllobet.github.io/ts-only/docs/): options, monorepos, the GitHub Action's inputs and outputs, troubleshooting
- [Use with AI agents](https://marcllobet.github.io/ts-only/docs/guide/ai-agents/): a skill and `llms.txt`
- [Changelog](https://github.com/MarcLlobet/ts-only/blob/main/CHANGELOG.md)
