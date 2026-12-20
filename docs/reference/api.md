---
title: API and ESLint
description: Use the check from code, and as an ESLint rule that marks a JavaScript file in your editor.
---

# API and ESLint

The package has two entry points besides the command line tool. Both use the same check as the CLI and the Action, so they never disagree about what counts as JavaScript: the files git tracks, minus the ones a [`.tsonlyignore`](/guide/ignoring) lists.

| Import           | What it is                                                       |
| ---------------- | ---------------------------------------------------------------- |
| `ts-only`        | The check as functions, for scripts and tools of your own.       |
| `ts-only/eslint` | An ESLint rule, so a JavaScript file is an error in your editor. |

Nothing else in the package can be imported. It needs Node.js 18 or later, and it is an ES module: there is no `require("ts-only")`.

## `ts-only`

```ts
import { check, findJavaScript } from "ts-only";

const { files, ignored, total, unused } = check();
// files: JavaScript git tracks that nothing excepts, ignored: the ones a .tsonlyignore lists.
```

| Export                          | Returns                                                                            |
| ------------------------------- | ---------------------------------------------------------------------------------- |
| `check(paths?)`                 | What the CLI reports: `files`, `ignored`, `total` (files git tracks) and `unused`. |
| `findJavaScript(paths?)`        | Only the JavaScript files that fail the check.                                     |
| `findUnusedIgnoreLines(paths?)` | The lines of `.tsonlyignore` files that match no JavaScript file.                  |
| `IGNORE_FILE`                   | The name of the file, `.tsonlyignore`.                                             |
| `Result`, `UnusedLine`          | The types of what they return.                                                     |

`paths` is a folder or file, or an array of them, relative to the current folder. The default is the whole repository. The functions run `git`, so they throw an error if git is missing or the folder is not inside a repository.

## `ts-only/eslint`

```ts
// eslint.config.ts (ESLint loads a TypeScript config with jiti)
import tsOnly from "ts-only/eslint";

export default [...tsOnly.configs.recommended];
```

The recommended config turns `ts-only/no-javascript-files` on as an error for every `.js`, `.jsx`, `.mjs` and `.cjs` file. The message is the one the CLI prints, with the TypeScript name the file should have.

ESLint is a peer dependency, and an optional one: you only need it installed if you use this entry point (ESLint 9 or later, with the flat config).

### What it can and cannot see

- **Only the files ESLint lints.** If your configuration ignores JavaScript files, or never matches them, the rule never sees them. The recommended config asks for all four extensions, but a global `ignores` still wins.
- **Only the files git tracks.** A new file shows up once you `git add` it, the same as with the command. The list is read again at most once a second, so an editor picks up a change quickly.
- **Exceptions are the `.tsonlyignore`**, not ESLint's `ignores` or an `eslint-disable` comment, so the editor, the CLI and CI always agree.

This is a complement to the command, not a replacement: the command also reports unused `.tsonlyignore` lines, and it checks files ESLint doesn't lint.
