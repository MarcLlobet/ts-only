---
title: Monorepos
description: Check several packages at once, or one package at a time.
---

# Monorepos

A monorepo is one git repository, so ts-only works at the root with no extra setup. You can also narrow it down.

## Check the packages you care about

Pass several folders in one run:

```sh
npx ts-only apps/web packages/ui
```

A file that appears under more than one of them is reported once.

In GitHub Actions, put one folder per line in `path`:

```yaml
- uses: MarcLlobet/ts-only@v2
  with:
    path: |
      apps/web
      packages/ui
```

## One script at the root

A single check at the root is usually enough, and it is fast because it only reads git's list of files:

```json [package.json]
{
  "scripts": {
    "check:ts-only": "ts-only"
  }
}
```

## One script per package

If your task runner builds a graph of per-package tasks, give each package a script. ts-only works from a subfolder of the repository and checks that folder. The `.tsonlyignore` at the root still applies:

```json [packages/ui/package.json]
{
  "scripts": {
    "check:ts-only": "ts-only ."
  }
}
```

Run them all with your workspace tool:

::: code-group

```sh [npm]
npm run check:ts-only --workspaces --if-present
```

```sh [pnpm]
pnpm -r run check:ts-only
```

```sh [yarn]
yarn workspaces foreach --all run check:ts-only
```

:::

Each package finds ts-only through the one installed at the root. The exception is Yarn (Berry), which only exposes a package's own dependencies to its scripts: run `yarn workspace <name> add --dev ts-only` in each package that has the script.

## Exceptions per package

Put a [`.tsonlyignore`](/guide/ignoring) in the package that needs it. Its patterns apply to that package only, so one team's exceptions don't hide JavaScript in another.
