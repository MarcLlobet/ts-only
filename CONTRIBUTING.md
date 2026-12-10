# Contributing

```sh
pnpm install
pnpm test
pnpm run lint
pnpm run tscheck
pnpm run build:site   # builds the website and the documentation into _site/
```

The documentation is Markdown in `docs/`. Add a page there and list it in `site/docs-config.ts`; the tests check that every link and anchor in it is valid. A configuration snippet (a workflow, a hook, a task) is not written in the page: it is a file in `docs/snippets/<id>/`, at the path where users put it, and the page includes it with `<<< snippet <id>`. The landing page and the end-to-end tests read that same file. Which tools exist, and how each is verified, is the list in `site/tools.ts`; the picker and the compatibility tables are generated from it.

## Releases

Releases are automatic. Start the pull request title with `patch:`, `minor:` or `major:` (a check enforces it), or with `skip:` for a change that should not release, such as documentation or the website. When it is merged into `main` (squash or merge commit), the Release workflow bumps the version, adds the title to [`CHANGELOG.md`](CHANGELOG.md) and the GitHub release notes, moves the major tag (`v2`) and publishes to npm with Trusted Publishing (no token needed). A `skip:` pull request never releases by itself, but it is listed under **Other changes** in the notes of the next release that does, so nothing you merged goes unmentioned. Commits without a prefix are not listed at all.

## Tests

`pnpm test` is fast and offline: unit tests and the documentation tests (every link and anchor in `docs/`, and that each snippet parses and runs ts-only). It is what the pre-commit hook and the `CI` workflow run.

`pnpm run test:e2e` runs the end-to-end tests in `e2e/`. They install and run the real tools the documentation recommends, so they need network access, and some need Docker:

| Command              | What it proves                                                                                                                                                                                                                          | Needs                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `test:e2e:hooks`     | the documented Husky (npm, pnpm, yarn, bun), lint-staged, Lefthook, simple-git-hooks, pre-commit and package script setups block JavaScript on a real `git commit`; workspaces (npm, pnpm, yarn 4)                                      | network; bun and pre-commit are skipped locally when not installed |
| `test:e2e:providers` | the documented GitHub workflow (run with `act`, using this branch's Action) and GitLab job (`gitlab-ci-local`); the CircleCI, Bitbucket, Azure and Jenkins commands in the images they name, and what the docs claim about those images | Docker, `act` and `gitlab-ci-local`: practically CI-only           |
| `test:e2e:schemas`   | the Bitbucket, Azure and VS Code tasks examples are valid for their vendor schema (vendored in `e2e/schemas/`; `pnpm run schemas:update` refreshes them); the tools with a schema are the ones marked in `site/tools.ts`                | nothing                                                            |

In CI they are the `E2E` workflow (`.github/workflows/e2e.yml`), with one job per integration. It runs on pull requests that touch `docs/`, `e2e/`, `site/`, `src/` or their dependencies (path-filtered), when `main`'s pinned versions, snippets or tests change, after each `Release` workflow completes on `main`, every Monday, and on demand.

## Integrations

Every integration is an entry in `site/tools.ts`, and its id is the thread through everything:

| Where                         | What                                                                                               |
| ----------------------------- | -------------------------------------------------------------------------------------------------- |
| `docs/snippets/<snippet>/`    | the configuration the documentation shows, and the tests run                                       |
| `e2e/…` tests named `[<id>] …` | its end-to-end tests; the prefix is how its job finds them                                        |
| the E2E job `<name> [<id>]`   | one per integration, generated from `site/tools.ts` by `scripts/e2e.ts`                           |
| `check.pins` and `check.setup` | the versions of the tool its test installs, and what its job installs first                       |
| the label `integration:<id>`  | on Renovate's pull requests that update one of its pins or images; that pull request runs only its job |
| **Last run** on the website   | its latest result on `main`, linking to the job, with the versions it tested                      |

To add an integration: add it to `site/tools.ts` with a snippet and a `check`, write its tests with names starting `[<id>] `, pin the third-party tools they install in `check.pins`, and run `pnpm run renovate:update`. Its job, its Renovate watch and its place on the website follow from that. A test fails when `renovate.json` is out of date, and a job fails when no test with its prefix ran.

Renovate only watches the integrations (`enabledManagers` in `renovate.json`); Dependabot keeps the project's own dependencies and actions. It needs the [Renovate GitHub app](https://github.com/apps/renovate) installed on the repository.

## Git versions

ts-only supports git 2.0 and later (2.5 for `ts-only migrate`); [the compatibility page](docs/reference/compatibility.md#git) says what each version can do. Every git command ts-only runs is an operation in the table in `src/git.ts`, with its forms newest first and the release that introduced each. The code asks for an operation (`gitArgs("currentBranch")`) instead of writing the command, and gets the newest form the installed git has; `git --version` is read once per run.

`COMMAND_NEEDS` in `src/git.ts` lists the operations each command runs, and the CLI checks them against the installed git before the command starts. The minimum git of each command is computed from the table, never written down. To add a git command:

1. Add the operation to `src/git.ts`. If its syntax changed over time, list each form with its release.
2. Call it with `gitArgs("yourOperation")`, and add it to each command that runs it in `COMMAND_NEEDS`. `src/git.test.ts` fails until the table matches the code.
3. If it has several forms, compare them in `src/git.test.ts`: every form of an operation must take the same input and print the same thing.

The `Compatibility` workflow (`.github/workflows/compatibility.yml`) runs the unit tests on Windows, macOS and git 2.0 and 2.5, and installs the packed CLI and runs every command (`e2e/node/check.sh`) on Node.js 18 with git 2.0 and 2.5, on Windows and macOS, and on the newest Node.js. The compatibility page says why each job is there. A new command belongs in `e2e/node/check.sh` too. If a new operation raises a command's minimum git, the test of minimums and the compatibility page change with it.
