---
title: Troubleshooting
description: What the errors mean and how to fix them.
---

# Troubleshooting

When it can't run, ts-only prints the reason, after `ERROR` in a terminal or `ts-only: ` elsewhere, and exits with `2`.

## is not inside a git repository

ts-only reads git's list of files, so it has to run inside a repository.

- Run it from inside the project.
- In CI, run the checkout step before ts-only.
- In a Docker build, make sure the `.git` folder is in the build context.

## git is not installed

It needs the `git` command. Slim container images, such as `node:24-slim` and `node:24-alpine`, don't include it. Use the full image, or install git before running ts-only.

## git failed {#dubious-ownership}

The text after `git failed:` is git's own message. The most common one is:

```text
ts-only: git failed: fatal: detected dubious ownership in repository at '/work'
```

It happens when the folder belongs to another user than the one running the command, which is typical inside containers. Tell git that the folder is safe:

```sh
git config --global --add safe.directory "$PWD"
```

## does not exist

A path you passed doesn't exist. Check the spelling, and where you run the command from: paths are relative to the current folder.

## .tsonlyignore already exists

`--init` only creates the first file, so it never overwrites yours. To keep a new file as JavaScript, add its path to the existing one. To start over, delete it and run `npx ts-only --init` again.

## unused line in .tsonlyignore

A line of a `.tsonlyignore` matches no JavaScript file git tracks, usually because the file was converted, renamed or deleted. The message gives the file, the line number and [the reason](/guide/ignoring#lines-that-match-nothing): delete that line.

If you expected the line to match something, check that the file is tracked (`git add` it) and that the pattern is anchored where you think. See [Patterns](/guide/ignoring#patterns).

## A file is not reported

- The summary says `0 passed (0)`: git tracks no files yet. Run `git add` first.
- It is not tracked by git yet. Run `git add` on it.
- A pattern in a [`.tsonlyignore`](/guide/ignoring) matches it. Check the one in its folder and in the folders above.
- Its extension isn't `.js`, `.jsx`, `.mjs` or `.cjs`.

## A file I deleted is still reported

ts-only goes by the list of files git tracks, not by what is on disk. A JavaScript file you removed with `rm` is still in git's index until you stage the deletion (`git add -A`, or `git rm` instead of `rm`). Once it is staged, it is no longer reported, and a [`.tsonlyignore`](/guide/ignoring) line for it becomes an unused line to delete.

The same goes for a `.tsonlyignore` that git tracks but is missing from disk: with no file there are no exceptions, so nothing is ignored.

## Still stuck?

Open an [issue](https://github.com/MarcLlobet/ts-only/issues) with the full output of `npx ts-only` and the output of `git --version` and `node --version`.
