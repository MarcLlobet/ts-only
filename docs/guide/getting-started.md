---
title: Getting started
description: Run ts-only without installing it, then add it to your project.
---

# Getting started

## Requirements

- Node.js 18 or later, and git, to use the command line tool.
- Nothing at all to use the [GitHub Action](/integrations/ci#github-actions).

Run it from inside a git repository. It only looks at files git tracks, so a file you have not run `git add` on yet is not checked.

## Try it without installing

::: code-group

```sh [npm]
npx ts-only
```

```sh [pnpm]
pnpm dlx ts-only
```

```sh [yarn]
yarn dlx ts-only
```

```sh [bun]
bunx ts-only
```

:::

::: info
`yarn dlx` needs Yarn 2 or later. With Yarn 1, install the package as shown below and run `yarn ts-only`.
:::

If the repository has no JavaScript, you get a confirmation and the exit code `0`:

```text
PASS No JavaScript files found

 Files  42 passed (42)
  Time  18ms
```

Otherwise, it lists every file with the fix, and exits with `1`. A fresh run on a repository with JavaScript looks like this:

```text
FAIL 1 JavaScript file found

  ✗ src/legacy.js → legacy.ts

  Rename it, or add it to .tsonlyignore if it has to stay JavaScript.

 Files  1 failed | 41 passed (42)
  Time  21ms
```

## Add it to your project

Install it as a development dependency, so everyone on the team and your CI run the same version:

::: code-group

```sh [npm]
npm install --save-dev ts-only
```

```sh [pnpm]
pnpm add --save-dev ts-only
```

```sh [yarn]
yarn add --dev ts-only
```

```sh [bun]
bun add --dev ts-only
```

:::

Then add a script, so it is one command away:

```json [package.json]
{
  "scripts": {
    "check:ts-only": "ts-only"
  }
}
```

```sh
npm run check:ts-only
```

## Check only part of the repository

Pass one or more folders or files:

```sh
npx ts-only src
npx ts-only apps/web packages/ui
npx ts-only src/app.js
```

## What next?

- You have JavaScript already? Start with [Adopting it in an existing codebase](/guide/adopting).
- Run it automatically: [Local development](/integrations/local) and [Continuous integration](/integrations/ci).
- Something has to stay JavaScript: [The .tsonlyignore file](/guide/ignoring).
