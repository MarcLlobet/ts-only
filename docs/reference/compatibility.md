---
title: Compatibility
description: The tools ts-only is documented for, and how each one is verified.
---

# Compatibility

Every tool this documentation shows is checked by an automated test, and the page says how. Each tool has its own job in the [E2E workflow](https://github.com/MarcLlobet/ts-only/actions/workflows/e2e.yml), and the **Last run** column links to its latest run on the main branch, with the versions of the tool it tested. The jobs run when the documentation, the source or the tests change, after every release, every week, and whenever a tool publishes a new version: the versions are pinned, and [Renovate](https://docs.renovatebot.com) proposes each new one in a pull request that runs that tool's job first.

[![CI](https://github.com/MarcLlobet/ts-only/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MarcLlobet/ts-only/actions/workflows/ci.yml)
[![E2E](https://github.com/MarcLlobet/ts-only/actions/workflows/e2e.yml/badge.svg?branch=main)](https://github.com/MarcLlobet/ts-only/actions/workflows/e2e.yml)

## How each tool is checked

| Level          | What it means                                                                                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Real tool**  | The documented snippet is applied to a throwaway repository and the actual tool runs it. The check fails when a JavaScript file is present, passes with TypeScript only, and passes again once the file is in `.tsonlyignore`. |
| **Same image** | The commands the example uses run inside the image it names. This proves the commands and the image, not the provider's own service.                                                                                           |
| **Schema**     | The documented configuration is validated against the official schema published on [SchemaStore](https://www.schemastore.org).                                                                                                 |

Each snippet on the documentation and on the landing page is a file in `docs/snippets`, and the tests run that same file, so what you read is what is tested.

## Continuous integration

<<< table ci

## Git hooks, scripts and editors

<<< table local

## Systems and Node.js

The command line tool runs on **Linux, macOS and Windows**, with **Node.js 18 or later**. The GitHub Action doesn't depend on your Node.js version, because it runs on the one GitHub provides.

The [Compatibility workflow](https://github.com/MarcLlobet/ts-only/blob/main/.github/workflows/compatibility.yml) checks this on every pull request that changes the code. It packs ts-only as npm would publish it, installs it into a throwaway project and runs every command (the check, `ignore`, `migrate`, `skill`, `help`) on:

| Job | Why it is there |
| --- | --- |
| Node.js 18 with git 2.0 | The oldest setup ts-only supports. `migrate` must refuse it and say why. |
| Node.js 18 with git 2.5 | The oldest setup where `migrate` works. |
| Node.js 18 on Windows | Windows paths, line endings and Git for Windows, on the oldest Node.js. |
| Node.js 18 on macOS | Apple's git, a temporary folder behind a symlink, on the oldest Node.js. |
| The newest Node.js | An API removed or changed since Node.js 18 would show here. |

The unit tests also run from source on Windows, macOS and Linux, and on git 2.0 and 2.5. Every combination would be dozens of jobs. Each one above covers a risk the others don't.

## Git

ts-only reads the file list from git, so git has to be installed. `package.json` has no way to declare that, so ts-only says so when it is missing. Every command checks the installed git before it starts, and stops with the git version it needs if this one is too old. `ts-only skill` runs no git, so it works without it.

| git | Check and `ts-only ignore` | `ts-only migrate` |
| --- | --- | --- |
| 2.5 or later (2015) | ✅ | ✅ |
| 2.0 to 2.4 (2014) | ✅ | ❌ It needs `git worktree`, and says so. |
| 1.9 and older | ❌ It stops before it starts and says which git it needs. | ❌ The same. |

These are measured, not guessed: the Compatibility workflow builds git 2.0 and 2.5 from source and runs the tests and the packed package on them, next to the newest git. Older releases were tried the same way: git 1.8.5 and 1.9 find JavaScript correctly but report some `.tsonlyignore` lines as unused when they are not, and older ones fail outright.

## Package managers

Husky, which runs the command line tool through each manager, is tested with **npm**, **pnpm**, **Yarn** (1.x) and **Bun**. Yarn workspaces are tested with Yarn 4.

## Not covered

- The providers' hosted services. Apart from GitHub, where this repository's own CI runs the Action, the runs use local runners or containers.
- Operating systems other than Linux.
- Newer versions of a tool than the ones installed when the checks last ran. With no schedule, a change upstream shows up on the next run, not before.

If you find an integration that doesn't work, [open an issue](https://github.com/MarcLlobet/ts-only/issues).
