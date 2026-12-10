---
title: CLI
description: The ts-only command, its arguments, its output and its exit codes.
---

# CLI

```text
ts-only [check] [paths...]
ts-only ignore
ts-only migrate [paths...] [--branch <name>] [--dir <folder>]
ts-only skill [--global | --dir <folder>] [--force]
ts-only help
```

`ts-only ignore` was the `--init` flag and `ts-only skill` was `--install-skill`. The old flags still work and print a warning, but will be removed in a future version.

## Check

`check` is the default, so `ts-only` and `ts-only check` do the same. To check a folder whose name is a command, write it as a path: `ts-only ./migrate`.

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

## `ts-only ignore`

```sh
npx ts-only ignore
```

Writes a `.tsonlyignore` in the current folder with one anchored line for each JavaScript file there is. See [Adopting it in an existing codebase](/guide/adopting).

If a `.tsonlyignore` exists, `ts-only ignore` changes nothing and exits with `2`.

## `ts-only migrate`

```sh
npx ts-only migrate
```

Renames every JavaScript file git tracks to its TypeScript name (`.js` to `.ts`, `.jsx` to `.tsx`, `.mjs` to `.mts`, `.cjs` to `.cts`) on a new branch named after the current one plus `-ts-only` (`main` becomes `main-ts-only`), and commits. The branch is checked out in its own folder next to the repository (a [git worktree](https://git-scm.com/docs/git-worktree)), so your folder, your branch and your uncommitted changes are left as they are. Nothing is pushed.

The files listed in a `.tsonlyignore` are renamed too, and their lines are deleted from it. Pass folders or files to rename only those. A file whose TypeScript name already exists is left alone and listed.

The files are only renamed: the code is not changed and not type-checked, so the branch may not compile yet. Go to the folder it prints, run your compiler, and fix what it reports. When you no longer need the folder, `git worktree remove` it.

| Option            | What it does                                                    |
| ----------------- | --------------------------------------------------------------- |
| `--branch <name>` | Creates this branch instead of `<current branch>-ts-only`.      |
| `--dir <folder>`  | Checks it out in this folder instead of next to the repository. |

It exits with `2` and creates nothing if the branch or the folder already exists, or if the repository has no commit yet.

## `ts-only skill`

```sh
npx ts-only skill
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

## `ts-only help`

Lists the commands and their options. `--help` and `-h` do the same.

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
| `0`  | No JavaScript files were found (or a command such as `ts-only ignore` succeeded).                                                                                              |
| `1`  | At least one JavaScript file, or one unused line in a `.tsonlyignore`, was found.                                                                                         |
| `2`  | It could not run: a path does not exist, it is not inside a git repository, git is missing or failed, `ts-only ignore` found a `.tsonlyignore` already, `ts-only migrate` found its branch or folder already, or an option has no value. |

Errors that stop it from running print `ts-only: ` followed by the reason. See [Troubleshooting](/guide/troubleshooting).
