---
title: Compatibility
description: The tools ts-only is documented for, and how each one is verified.
---

# Compatibility

Every tool this documentation shows is checked by an automated test. The checks run on every pull request. The ones that install the real tools (hooks and providers) also run every week, so a change in an upstream tool shows up here before it reaches you.

[![CI](https://github.com/MarcLlobet/ts-only/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MarcLlobet/ts-only/actions/workflows/ci.yml)
[![Hooks](https://github.com/MarcLlobet/ts-only/actions/workflows/hooks.yml/badge.svg?branch=main)](https://github.com/MarcLlobet/ts-only/actions/workflows/hooks.yml)
[![Providers](https://github.com/MarcLlobet/ts-only/actions/workflows/providers.yml/badge.svg?branch=main)](https://github.com/MarcLlobet/ts-only/actions/workflows/providers.yml)

## How each tool is checked

| Level            | What it means                                                                                                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Run for real** | The documented snippet is applied to a throwaway repository and the actual tool runs it. The check fails when a JavaScript file is present, passes with TypeScript only, and passes again once the file is in `.tsonlyignore`. |
| **Same image**   | The provider has no official way to run its pipeline locally, so the documented commands run inside the image the example names. This proves the commands and the image, not the provider's own service.                       |
| **Schema**       | The documented configuration is validated against the official schema published on [SchemaStore](https://www.schemastore.org). It catches misspelled or missing keys.                                                          |

The snippets are read from this documentation when the tests run, so a page can't drift from what is tested.

## Continuous integration

| Tool                        | Run for real | Schema | How                                                                                                                 |
| --------------------------- | ------------ | ------ | ------------------------------------------------------------------------------------------------------------------- |
| GitHub Actions (the Action) | ✅           | ✅     | [`act`](https://github.com/nektos/act) runs the workflow, with the published Action and with this repository's own. |
| GitHub Actions (the CLI)    | ✅           | ✅     | `act`, with `npx ts-only`.                                                                                          |
| GitLab CI                   | ✅           | ✅     | [`gitlab-ci-local`](https://github.com/firecow/gitlab-ci-local) with Docker.                                        |
| CircleCI                    | ✅           | ✅     | `circleci local execute` runs the job. It can't run a whole workflow, and it needs the legacy `0.1` CLI.            |
| Bitbucket Pipelines         | Same image   | ✅     | There is no official local runner. The commands run in `node:24`.                                                   |
| Azure Pipelines             | Same image   | ✅     | There is no official local runner. `node:24` stands in for the hosted agent.                                        |
| Jenkins                     | Same image   | —      | No schema exists for a `Jenkinsfile`. The commands run in `node:24`.                                                |

The CI examples run the published `ts-only` (the `v2` Action and `npx ts-only`), which is what you get.

## Git hooks, scripts and editors

| Tool                           | Run for real | Schema | How                                                                                                    |
| ------------------------------ | ------------ | ------ | ------------------------------------------------------------------------------------------------------ |
| Package scripts                | ✅           | ✅     | `npm run check:ts-only`.                                                                               |
| Husky                          | ✅           | —      | A real commit, with npm, pnpm, Yarn 1 and Bun. The examples are shell commands, so there is no schema. |
| lint-staged                    | ✅           | ✅     | Called from a Husky hook. It only runs ts-only when a JavaScript file is staged.                       |
| Lefthook                       | ✅           | ✅     | A real commit.                                                                                         |
| simple-git-hooks               | ✅           | —      | A real commit. SchemaStore has no schema for its settings.                                             |
| pre-commit                     | ✅           | ✅     | A real commit, with `pre-commit` installed from PyPI.                                                  |
| Workspaces (npm, pnpm, Yarn 4) | ✅           | ✅     | The aggregated command in a small monorepo.                                                            |
| VS Code tasks                  | —            | ✅     | An editor task, so it is validated and not run.                                                        |

## Package managers

Husky, which runs the command line tool through each manager, is tested with **npm**, **pnpm**, **Yarn** (1.x) and **Bun**. Yarn workspaces are tested with Yarn 4.

## Not covered

- The providers' hosted services. Apart from GitHub, where this repository's own CI runs the Action, the runs above use local runners or containers.
- Operating systems other than Linux.
- Versions of a tool newer than the ones the weekly run installs.

If you find an integration that doesn't work, [open an issue](https://github.com/MarcLlobet/ts-only/issues).
