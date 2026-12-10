---
title: Compatibility
description: The tools ts-only is documented for, and how each one is verified.
---

# Compatibility

Every tool this documentation shows is checked by an automated test, and the page says how. The end-to-end checks run when the documentation, the source or the tests change, after every release, and on demand. They don't run on a schedule.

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

## Node.js

The command line tool needs **Node.js 18 or later**. In CI, the [E2E workflow](https://github.com/MarcLlobet/ts-only/blob/main/.github/workflows/e2e.yml) installs the packed package on every Node.js line from that minimum to the newest, and checks that it fails on a JavaScript file, passes after `ts-only ignore`, and reports a missing path as an error. The GitHub Action doesn't depend on your Node.js version, because it runs on the one GitHub provides.

## Git

ts-only reads the file list from git, so git has to be installed. `package.json` has no way to declare that, so ts-only says so when it is missing. The check and `ts-only ignore` only use git commands that are well over ten years old. `ts-only migrate` uses `git worktree`, so it needs **git 2.5 or later** (2015), and it says so on an older one.

## Package managers

Husky, which runs the command line tool through each manager, is tested with **npm**, **pnpm**, **Yarn** (1.x) and **Bun**. Yarn workspaces are tested with Yarn 4.

## Not covered

- The providers' hosted services. Apart from GitHub, where this repository's own CI runs the Action, the runs use local runners or containers.
- Operating systems other than Linux.
- Newer versions of a tool than the ones installed when the checks last ran. With no schedule, a change upstream shows up on the next run, not before.

If you find an integration that doesn't work, [open an issue](https://github.com/MarcLlobet/ts-only/issues).
