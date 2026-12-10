---
title: CLI
description: The ts-only command, its arguments, its output and its exit codes.
---

# CLI

```text
ts-only [paths...]
ts-only --init
ts-only --install-skill [--global | --dir <folder>] [--force]
```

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

When a check finds an older skill in `.claude/skills/ts-only/` (from the folder where you run it), it prints a warning to the standard error, without changing the exit code:

```text
The ts-only skill in .claude/skills/ts-only is 2.1.0, older than ts-only 2.3.0. Run `npx ts-only --install-skill` to update it.
```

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
| `0`  | No JavaScript files were found (or `--init` or `--install-skill` succeeded).                                                                                              |
| `1`  | At least one JavaScript file, or one unused line in a `.tsonlyignore`, was found.                                                                                         |
| `2`  | It could not run: a path does not exist, it is not inside a git repository, git is missing or failed, `--init` found a `.tsonlyignore` already, or `--dir` has no folder. |

Errors that stop it from running print `ts-only: ` followed by the reason. See [Troubleshooting](/guide/troubleshooting).
