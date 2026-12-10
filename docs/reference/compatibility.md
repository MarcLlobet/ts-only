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

The snippets are read from this documentation when the tests run, so a page can't drift from what is tested.

## Continuous integration

| Tool                | Verified by           | How                                                                                                       |
| ------------------- | --------------------- | --------------------------------------------------------------------------------------------------------- |
| GitHub Actions      | Real tool             | [`act`](https://github.com/nektos/act) runs the documented workflow with this repository's Action.        |
| GitLab CI           | Real tool             | [`gitlab-ci-local`](https://github.com/firecow/gitlab-ci-local) with Docker.                              |
| CircleCI            | Same image            | The commands run in `cimg/node:lts`. The current CircleCI CLI can't run a job locally.                    |
| Bitbucket Pipelines | Same image and schema | There is no official local runner. The commands run in `node:24`, and the config is validated.            |
| Azure Pipelines     | Same image and schema | There is no official local runner. `node:24` stands in for the hosted agent, and the config is validated. |
| Jenkins             | Same image            | No schema exists for a `Jenkinsfile`. The commands run in `node:24`.                                      |

## Git hooks, scripts and editors

| Tool             | Verified by | How                                                                              |
| ---------------- | ----------- | -------------------------------------------------------------------------------- |
| Package scripts  | Real tool   | `npm run check:ts-only`.                                                         |
| Husky            | Real tool   | A real commit, with npm, pnpm, Yarn 1 and Bun.                                   |
| lint-staged      | Real tool   | Called from a Husky hook. It only runs ts-only when a JavaScript file is staged. |
| Lefthook         | Real tool   | A real commit.                                                                   |
| simple-git-hooks | Real tool   | A real commit.                                                                   |
| pre-commit       | Real tool   | A real commit, with `pre-commit` installed from PyPI.                            |
| Workspaces       | Real tool   | The aggregated command with npm, pnpm and Yarn 4 in a small monorepo.            |
| VS Code tasks    | Schema      | An editor task, so it is validated and not run.                                  |

## Node.js

The command line tool needs **Node.js 18 or later**. An end-to-end test (`pnpm run test:e2e:node`) installs the packed package and runs it on Node.js **18, 20, 22, 24 and 26**, each fetched with npx: it has to fail on a JavaScript file, pass after `--init`, and report a missing path as an error. The GitHub Action doesn't depend on your Node.js version, because it runs on the one GitHub provides.

## Package managers

Husky, which runs the command line tool through each manager, is tested with **npm**, **pnpm**, **Yarn** (1.x) and **Bun**. Yarn workspaces are tested with Yarn 4.

## Not covered

- The providers' hosted services. Apart from GitHub, where this repository's own CI runs the Action, the runs use local runners or containers.
- Operating systems other than Linux.
- Newer versions of a tool than the ones installed when the checks last ran. With no schedule, a change upstream shows up on the next run, not before.

If you find an integration that doesn't work, [open an issue](https://github.com/MarcLlobet/ts-only/issues).
