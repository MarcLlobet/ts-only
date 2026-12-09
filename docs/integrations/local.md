---
title: Local development
description: Run ts-only from package scripts, Git hooks and your editor, with the tools you already use.
---

# Local development

Catching a JavaScript file on your machine is cheaper than catching it in a pull request. This page shows how to run ts-only locally with the usual tools. For CI, see [Continuous integration](/integrations/ci).

The commands below assume ts-only is installed as a development dependency (see [Getting started](/guide/getting-started#add-it-to-your-project)). Pick your package manager in any tab and the rest of the page remembers it.

## Package scripts

A script gives everyone, and every other tool, one name to call:

```json [package.json]
{
  "scripts": {
    "check:ts-only": "ts-only",
    "check": "npm run check:ts-only && npm run lint && npm run typecheck"
  }
}
```

## Husky

[Husky](https://typicode.github.io/husky/) runs a script before each commit. Create the hook file with the command for your package manager:

::: code-group

```sh [npm]
npx ts-only
```

```sh [pnpm]
pnpm exec ts-only
```

```sh [yarn]
yarn ts-only
```

```sh [bun]
bunx ts-only
```

:::

Put that line in `.husky/pre-commit`. For example, to create it from the terminal:

```sh
echo "npx ts-only" >> .husky/pre-commit
```

If the hook already runs other checks, add the line to the list, ideally first: it finishes in a moment and fails fast.

## lint-staged

[lint-staged](https://github.com/lint-staged/lint-staged) hands the staged files to a command. ts-only accepts paths, so you can run it only when a JavaScript file is staged:

```json [package.json]
{
  "lint-staged": {
    "*.{js,jsx,mjs,cjs}": "ts-only"
  }
}
```

Run lint-staged from your Git hook, for example with the line `npx lint-staged` in `.husky/pre-commit` (see [Husky](#husky)). It checks just the staged JavaScript files, still honouring `.tsonlyignore`. Staged files that are already ignored pass, and when no JavaScript is staged ts-only does not run.

## Lefthook

```yaml [lefthook.yml]
pre-commit:
  commands:
    ts-only:
      run: npx ts-only
```

## simple-git-hooks

```json [package.json]
{
  "simple-git-hooks": {
    "pre-commit": "npx ts-only"
  }
}
```

Run `npx simple-git-hooks` once after changing it, to install the hook.

## pre-commit

With the [pre-commit](https://pre-commit.com) framework, define a local hook. `pass_filenames: false` makes it check the whole repository:

```yaml [.pre-commit-config.yaml]
repos:
  - repo: local
    hooks:
      - id: ts-only
        name: ts-only
        entry: npx ts-only
        language: system
        pass_filenames: false
```

## VS Code

Add a task, and run it from **Terminal → Run Task**:

```json [.vscode/tasks.json]
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "ts-only",
      "type": "shell",
      "command": "npx ts-only",
      "problemMatcher": []
    }
  ]
}
```

## Keep it fast

ts-only reads git's list of files and never reads their contents, so it takes a moment even in a large repository. That is why it is safe to run on every commit. If you still want it to run less often, check only the folders you edit by passing paths, as in the [monorepo guide](/guide/monorepos).
