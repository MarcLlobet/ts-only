# Contributing

```sh
pnpm install
pnpm test
pnpm run lint
pnpm run tscheck
pnpm run build:site   # builds the website and the documentation into _site/
```

The documentation is Markdown in `docs/`. Add a page there and list it in `site/docs-config.ts`; the tests check that every link, anchor and example in it is valid.

## Releases

Releases are automatic. Start the pull request title with `patch:`, `minor:` or `major:` (a check enforces it), or with `skip:` for a change that should not release, such as documentation or the website. When it is merged into `main` (squash or merge commit), the Release workflow bumps the version, adds the title to [`CHANGELOG.md`](CHANGELOG.md) and the GitHub release notes, moves the major tag (`v2`) and publishes to npm with Trusted Publishing (no token needed). `skip:` pull requests and commits without a prefix don't release anything.

## Tests

`pnpm test` is fast and offline: unit tests and the documentation tests (every link, anchor and example in `docs/`). It is what the pre-commit hook and the `CI` workflow run.

`pnpm run test:e2e` runs the end-to-end tests in `e2e/`. They install and run the real tools the documentation recommends, so they need network access, and some need Docker:

| Command              | What it proves                                                                                                                                                                                                                              | Needs                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `test:e2e:hooks`     | the documented Husky (npm, pnpm, yarn, bun), lint-staged, Lefthook, simple-git-hooks, pre-commit and package script setups block JavaScript on a real `git commit`; workspaces (npm, pnpm, yarn 4)                                          | network; bun and pre-commit are skipped locally when not installed |
| `test:e2e:providers` | the documented GitHub workflow (run with `act`, using this branch's Action) and GitLab job (`gitlab-ci-local`); the CircleCI, Bitbucket, Azure and Jenkins commands in the images they name, and what the docs claim about those images     | Docker, `act` and `gitlab-ci-local`: practically CI-only           |
| `test:e2e:schemas`   | the Bitbucket, Azure and VS Code tasks examples are valid for their vendor schema (vendored in `e2e/schemas/`; `pnpm run schemas:update` refreshes them); every other documented config must be checked by a real tool or be listed as such | nothing                                                            |

In CI they are the `E2E` workflow (`.github/workflows/e2e.yml`). It runs on pull requests that touch `docs/`, `e2e/`, `src/` or their dependencies (path-filtered), after each `Release` workflow completes on `main`, and on demand. There is no schedule.
