---
title: Local development
description: Run ts-only from package scripts, Git hooks and your editor, with the tools you already use.
---

# Local development

Catching a JavaScript file on your machine is cheaper than catching it in a pull request. This page shows how to run ts-only locally with the usual tools. For CI, see [Continuous integration](/integrations/ci).

The commands below assume ts-only is installed as a development dependency (see [Getting started](/guide/getting-started#add-it-to-your-project)). Pick your package manager in any tab and the rest of the page remembers it.

## Package scripts

A script gives everyone, and every other tool, one name to call:

<<< snippet scripts

## Husky

[Husky](https://typicode.github.io/husky/) runs a script before each commit. Create the hook file with the command for your package manager:

::: code-group

<<< snippet husky-npm [npm]

<<< snippet husky-pnpm [pnpm]

<<< snippet husky-yarn [yarn]

<<< snippet husky-bun [bun]

:::

Put that line in `.husky/pre-commit`. For example, to create it from the terminal:

```sh
echo "npx ts-only" >> .husky/pre-commit
```

If the hook already runs other checks, add the line to the list, ideally first: it finishes in a moment and fails fast.

## lint-staged

[lint-staged](https://github.com/lint-staged/lint-staged) hands the staged files to a command. ts-only accepts paths, so you can run it only when a JavaScript file is staged:

<<< snippet lint-staged

Run lint-staged from your Git hook, for example with the line `npx lint-staged` in `.husky/pre-commit` (see [Husky](#husky)). It checks just the staged JavaScript files, still honouring `.tsonlyignore`. Staged files that are already ignored pass, and when no JavaScript is staged ts-only does not run.

## Lefthook

<<< snippet lefthook

## simple-git-hooks

<<< snippet simple-git-hooks

Run `npx simple-git-hooks` once after changing it, to install the hook.

## pre-commit

With the [pre-commit](https://pre-commit.com) framework, define a local hook. `pass_filenames: false` makes it check the whole repository:

<<< snippet pre-commit

## ESLint

ESLint can show a JavaScript file as an error in your editor, as soon as you open it. Add ts-only's config to yours (ESLint 9 or later, flat config; a TypeScript config needs [jiti](https://github.com/unjs/jiti)):

<<< snippet eslint

That is the whole setup: `ts-only/eslint` is a list of config objects, not a plugin, and ESLint stays an optional peer dependency. It reports every `.js`, `.jsx`, `.mjs` and `.cjs` file ESLint is given, with the TypeScript name it should have. It does not replace the command: CI still runs `npx ts-only`, and that is what decides.

### Exceptions

A file you keep as JavaScript is an exception in the [`.tsonlyignore`](/guide/ignoring), and ESLint has to agree, or the editor and CI would say different things. The config asks git for the files the `.tsonlyignore` files list, the same question the command asks, so there is one list for the editor, the command and CI, nested `.tsonlyignore` files included. You don't add the files to ESLint's `ignores`, nor an `/* eslint-disable */` comment: the first makes a second list that drifts, and the second hides the error in the editor while CI still fails.

### What to know

- **Run ESLint from the folder of its config.** The list of exceptions is read when the config loads, relative to the folder ESLint runs in.
- **Without git** (a copy of the sources, for instance) nothing is excepted, so the files show as errors instead of being silently skipped.
- **ESLint only sees the files it lints.** If your configuration ignores JavaScript files, the rule never sees them.
- **Files git doesn't track.** The command checks what git tracks, so a new JavaScript file is an error in ESLint right away and in the command after `git add`.
- **A repository with no JavaScript.** With nothing else in your config, ESLint stops with "all of the files matching the glob pattern are ignored". It doesn't when the config also lints your TypeScript.

## VS Code

Add a task, and run it from **Terminal → Run Task**:

<<< snippet vscode

## Keep it fast

ts-only reads git's list of files and never reads their contents, so it takes a moment even in a large repository. That is why it is safe to run on every commit. If you still want it to run less often, check only the folders you edit by passing paths, as in the [monorepo guide](/guide/monorepos).
