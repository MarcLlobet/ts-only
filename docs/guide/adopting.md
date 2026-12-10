---
title: Adopting it in an existing codebase
description: Start with the JavaScript you already have and convert it at your own pace.
---

# Adopting it in an existing codebase

You don't have to convert everything before turning the check on. The idea is to **freeze** the JavaScript you have today, make every _new_ JavaScript file fail, and then shrink the list as you convert.

## 1. Record what you have

```sh
npx ts-only ignore
```

This writes a [`.tsonlyignore`](/guide/ignoring) with one line for every JavaScript file git tracks today:

```gitignore [.tsonlyignore]
# JavaScript files that existed when ts-only was added.
# Convert them to TypeScript and delete their line.
/scripts/deploy.js
/src/legacy.js
/webpack.config.js
```

From now on, `npx ts-only` passes, and a new `.js` file fails.

::: info
`ts-only ignore` creates the file once. If `.tsonlyignore` already exists it stops with an error and changes nothing, so it can never overwrite the exceptions you wrote by hand. To start over, delete the file and run it again.
:::

## 2. Commit it and turn the check on

Commit `.tsonlyignore`, then run ts-only in [your CI](/integrations/ci) and, if you like, in a [Git hook](/integrations/local).

## 3. Convert at your own pace

Rename a file, fix what the compiler tells you, and delete its line from `.tsonlyignore`:

```sh
git mv src/legacy.js src/legacy.ts
```

Each rename shrinks the list. The lines left in `.tsonlyignore` are the work that remains. If you forget to delete a line, ts-only reminds you: a line that matches no JavaScript file is reported as an error.

## Files that can't be converted

Some JavaScript is not yours to convert, and its line should stay for good:

- **Generated files**, such as `public/mockServiceWorker.js`, which the tool that creates it overwrites.
- **Vendored code** you copy from upstream byte for byte.

Keep those lines, and add a comment saying why.

## Configuration files

Many tools can read a TypeScript config, but only with some help. When ts-only finds a config file it adds a hint, because this is where most migrations stall:

| File                                 | What the tool needs                                                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `eslint.config.js`                   | ESLint loads `eslint.config.ts` or `.mts` through [jiti](https://github.com/unjs/jiti). Install it as a development dependency. |
| Scripts you run with `node`          | Node 22.18 or later runs `.ts` and `.mts` files directly.                                                                       |
| `vite.config.js`, `vitest.config.js` | Both read `.ts` and `.mts` configs without extra setup.                                                                         |

If a tool can't load a TypeScript config yet, leave its file in `.tsonlyignore` until it can.
