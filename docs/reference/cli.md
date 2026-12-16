---
title: CLI
description: The ts-only command, its arguments, its output and its exit codes.
---

# CLI

```text
ts-only [paths...]
ts-only --init
ts-only --install-skill [--global | --dir <folder>] [--force]
ts-only --version
ts-only --help
```

A flag the command doesn't take fails with exit code `2` and changes nothing. `--help` prints the commands wherever it appears, and runs nothing else.

## Check

With no arguments, ts-only checks the whole repository, from the folder where you run it. Pass one or more folders or files to check just those.

```sh
npx ts-only                         # the whole repository
npx ts-only apps/web packages/ui    # several folders
npx ts-only src/app.js              # a single file
```

It lists the files git tracks, drops the ones in a [`.tsonlyignore`](/guide/ignoring), and reports the JavaScript that is left: `.js`, `.jsx`, `.mjs` and `.cjs`.

Each file is printed with the TypeScript name it should have:

| It finds | It suggests |
| -------- | ----------- |
| `.js`    | `.ts`       |
| `.jsx`   | `.tsx`      |
| `.mjs`   | `.mts`      |
| `.cjs`   | `.cts`      |

For config files (`*.config.js` and friends, and files like `.eslintrc.js`), the message adds that the tool needs a loader for TypeScript configs, or Node.js 22.18 or later.

## `--init`

```sh
npx ts-only --init
```

Writes a `.tsonlyignore` in the current folder with one anchored line for each JavaScript file there is. See [Adopting it in an existing codebase](/guide/adopting).

If a `.tsonlyignore` exists, `--init` changes nothing and exits with `2`.

## `--install-skill`

```sh
npx ts-only --install-skill
```

Copies the [agent skill](/guide/ai-agents) into `.claude/skills/ts-only/`, with the version of ts-only that installed it written into its frontmatter (`metadata.version`). The folder is always called `ts-only`, so running it again updates the copy instead of adding another one.

| Option           | What it does                                                                 |
| ---------------- | ---------------------------------------------------------------------------- |
| `--global`       | Installs it in `~/.claude/skills/`, for every project.                       |
| `--dir <folder>` | Installs it in `<folder>/ts-only/`, for agents that look somewhere else.     |
| `--force`        | Replaces a copy that is newer, or that has no version because it was edited. |

What it does depends on what is already there:

| It finds                     | It                                  |
| ---------------------------- | ----------------------------------- |
| Nothing                      | Installs it                         |
| An older version             | Replaces it                         |
| The same version             | Leaves it, even with `--force`      |
| A newer version              | Leaves it, unless you add `--force` |
| A `SKILL.md` with no version | Leaves it, unless you add `--force` |

## `--version` and `--help`

`--version` prints the version of ts-only. `--help` prints the commands and their options.

## Output

When it finds nothing, it prints to the standard output, with the files a [`.tsonlyignore`](/guide/ignoring) keeps:

```text
PASS No JavaScript files found

Ignored by .tsonlyignore
  ○ legacy.js
  ○ scripts/deploy.cjs

 Files  40 passed | 2 ignored (42)
  Time  18ms
```

`Files` counts every file git tracks in the paths checked. Only the first 20 ignored files are listed.

In a Git hook, in CI or when the output is piped, a passing check is one line:

```text
✓ No JavaScript files found (40 passed, 2 ignored)
```

When it finds something, it prints to the standard error:

```text
FAIL 2 JavaScript files found

  ✗ src/legacy.js → legacy.ts
  ✗ vite.config.mjs → vite.config.mts

  Rename them, or add them to .tsonlyignore if they have to stay JavaScript.
  Tools only load a TypeScript config with a loader (ESLint needs jiti) or on Node 22.18+.

 Files  2 failed | 40 passed (42)
```

If a `.tsonlyignore` has lines that match no JavaScript file, they are reported too, with the file and the line number (see [Lines that match nothing](/guide/ignoring#lines-that-match-nothing)):

```text
FAIL 1 unused line in .tsonlyignore

  ✗ .tsonlyignore:3  /src/legacy.js  migrated to legacy.ts

  Delete this line from .tsonlyignore.

 Files  42 passed (42)
Ignore  1 unused line
```

In a terminal, the version and the folder come first, and the output has colours. Set `NO_COLOR=1` to turn them off, or `FORCE_COLOR=1` to have them where there is no terminal, such as CI.

## Exit codes

| Code | Meaning                                                                                                                                                                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0`  | No JavaScript files were found, or `--init`, `--install-skill`, `--version` or `--help` succeeded. |
| `1`  | At least one JavaScript file, or one unused line in a `.tsonlyignore`, was found.                                                                                         |
| `2`  | It could not run: a flag it doesn't take, a path that does not exist, not inside a git repository, git missing or failing, `--init` finding a `.tsonlyignore` already, or `--dir` with no folder. |

Errors that stop it from running print `ERROR` and the reason in a terminal, and `ts-only: ` followed by the reason elsewhere. See [Troubleshooting](/guide/troubleshooting).
