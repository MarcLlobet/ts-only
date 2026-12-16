---
title: Introduction
description: What ts-only is, what it checks and what you can achieve with it.
---

# Introduction

ts-only is a check that fails when a JavaScript file (`.js`, `.jsx`, `.mjs` or `.cjs`) appears in your repository, and tells you how to fix it. It ships as a command line tool and as a GitHub Action.

```text
$ npx ts-only
FAIL 2 JavaScript files found

  ✗ src/legacy.js → legacy.ts
  ✗ vite.config.mjs → vite.config.mts

  Rename them, or add them to .tsonlyignore if they have to stay JavaScript.
  Tools only load a TypeScript config with a loader (ESLint needs jiti) or on Node 22.18+.

 Files  2 failed | 40 passed (42)
```

It has no configuration to learn. The only file it reads is an optional [`.tsonlyignore`](/guide/ignoring), and it works like `.gitignore`.

## What you can achieve

- **Keep a codebase TypeScript-only.** JavaScript can't drift back in through a copied snippet, a new script or a config file nobody thought about.
- **Migrate without a big bang.** [`npx ts-only --init`](/guide/adopting) records the JavaScript you have today, so only new files fail. You delete lines as you convert.
- **Review with less effort.** In a pull request, the [GitHub Action](/reference/github-action) annotates each JavaScript file with the fix, and you can make the check required to block merges.
- **Catch it before the pull request.** Run it in a [Git hook](/integrations/local) and the file never leaves your machine.
- **Use it from any CI.** It is a command that exits with `1` when it finds JavaScript, so [any CI system](/integrations/ci) can run it.

## How it works

1. It asks git for the files it tracks (`git ls-files`), so `node_modules`, build output and anything else you don't commit never counts.
2. It keeps the files with a JavaScript extension and drops the ones listed in `.tsonlyignore`.
3. For each file left, it prints the TypeScript name it should have: `.ts`, `.tsx`, `.mts` or `.cts`. Config files such as `eslint.config.mjs` also get a hint about the loader the tool needs.
4. It exits with `0` when there is nothing to report, `1` when it found JavaScript and `2` when it could not run. See the [CLI reference](/reference/cli).

It has no dependencies, and it needs Node.js 18 or later and git.

## Why not just `allowJs: false`?

`allowJs: false` only tells `tsc` to ignore JavaScript. A `.js` file still sits in the repository, unchecked, and nothing complains. ts-only looks at the files themselves, so it also catches config files, scripts and tests, and it names the TypeScript file each one should become.

The two work well together: the compiler option keeps JavaScript out of your build, and ts-only keeps it out of your repository.

## Next steps

- [Getting started](/guide/getting-started): run it in a minute.
- [Adopting it in an existing codebase](/guide/adopting): start with the JavaScript you already have.
- [Local development](/integrations/local) and [Continuous integration](/integrations/ci): examples for the tools you already use.
