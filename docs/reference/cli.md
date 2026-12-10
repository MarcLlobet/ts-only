---
title: CLI
description: The ts-only command, its arguments, its output and its exit codes.
---

# CLI

```text
ts-only [paths...]
ts-only --init
ts-only --migrate [paths...]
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

## `--migrate`

```sh
npx ts-only --migrate
```

Renames every JavaScript file git tracks to its TypeScript name: `.js` to `.ts`, `.jsx` to `.tsx`, `.mjs` to `.mts` and `.cjs` to `.cts`. It renames them in place with `git mv`, so each rename is staged and `git status` shows it as one, and any other change to those files, staged or not, stays as it was. The files listed in a `.tsonlyignore` are renamed too, and their lines are removed from it. Pass folders or files to rename only those.

Nothing is committed, and nothing is type-checked: the code is only renamed, so it may not compile yet. Run your compiler, fix what it reports, and commit when it builds. A file is left as it is when a file with its TypeScript name already exists, or when git tracks it but it is no longer in your folder; both are listed.

Some files have to stay JavaScript, such as a configuration file that a tool only reads as `.js`. Rename them back with `git mv` and list them in a `.tsonlyignore`.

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

When it finds nothing, it prints to the standard output:

```text
✅ No JavaScript files found.
```

When it finds something, it prints to the standard error:

```text
🚨 2 JavaScript files found:
  src/legacy.js: Rename it to legacy.ts, or add it to .tsonlyignore if it has to stay JavaScript.
  vite.config.mjs: Rename it to vite.config.mts, or add it to .tsonlyignore if it has to stay JavaScript.
```

If a `.tsonlyignore` has lines that match no JavaScript file, they are reported too, with the file and the line number (see [Lines that match nothing](/guide/ignoring#lines-that-match-nothing)):

```text
🚨 1 unused line in .tsonlyignore:
  .tsonlyignore:3: /src/legacy.js matches no JavaScript file. Delete the line.
```

## Exit codes

| Code | Meaning                                                                                                                                                                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0`  | No JavaScript files were found, or `--init`, `--migrate`, `--install-skill`, `--version` or `--help` succeeded. |
| `1`  | At least one JavaScript file, or one unused line in a `.tsonlyignore`, was found.                                                                                         |
| `2`  | It could not run: a flag it doesn't take, a path that does not exist, not inside a git repository, git missing or failing, `--init` finding a `.tsonlyignore` already, or `--dir` with no folder. |

Errors that stop it from running print `ts-only: ` followed by the reason. See [Troubleshooting](/guide/troubleshooting).
