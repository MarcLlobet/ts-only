# Contributing

```sh
pnpm install
pnpm test
pnpm run lint
pnpm run tscheck
pnpm run build:site   # builds the website and the documentation into _site/
```

The documentation is Markdown in `docs/`. Add a page there and list it in `site/docs-config.ts`; the tests check that every link and anchor in it is valid. A configuration snippet (a workflow, a hook, a task) is not written in the page: it is a file in `docs/snippets/<id>/`, at the path where users put it, and the page includes it with `<<< snippet <id>`. The landing page and the end-to-end tests read that same file. Which tools exist, and how each is verified, is the list in `site/tools.ts`; the picker and the compatibility tables are generated from it.

A pull request that changes the website or the documentation gets a preview at `https://marcllobet.github.io/ts-only/pr/<number>/`, and a comment with the link, updated on each push. It is for branches of this repository, not for forks. The preview goes away on the first deploy after the pull request is closed.

## Releases

Releases are automatic. Start the pull request title with `patch:`, `minor:` or `major:` (a check enforces it), or with `skip:` for a change that should not release, such as documentation or the website. When it is merged into `main` (squash or merge commit), the Main workflow (`.github/workflows/release.yml`) runs CI, Compatibility and E2E, and only if they all pass it bumps the version, adds the title to [`CHANGELOG.md`](CHANGELOG.md) and the GitHub release notes, moves the major tag (`v2`) and publishes to npm with Trusted Publishing (no token needed). Then it rebuilds the website, once per merge, whether or not it released. A `skip:` pull request never releases by itself, but it is listed under **Other changes** in the notes of the next release that does, so nothing you merged goes unmentioned. Commits without a prefix are not listed at all. The release job does not even start for a merge whose message has no `patch:`, `minor:` or `major:`, so if a release fails, re-run the failed run from the Actions tab: a later `skip:` merge will not retry it.

## Tests

`pnpm test` is fast and offline: unit tests and the documentation tests (every link and anchor in `docs/`, and that each snippet parses and runs ts-only). It is what the pre-commit hook and the `CI` workflow run.

The end-to-end tests install and run the real tools the documentation recommends, so they need network access, and the CI providers need Docker. Each integration has its own:

```sh
pnpm run build
sh e2e/run.sh lefthook   # installs what its tests need, and runs them
```

In CI they are the `E2E` workflow (`.github/workflows/e2e.yml`), with one job per integration. A pull request runs only the integrations whose files it changes. Every merge to `main` runs them all, before a release. To run them all on a branch, for instance after changing what the command prints, run the workflow by hand from the Actions tab.

## Integrations

Everything about an integration is in folders with its id, and that is how it is found. Nothing else lists them:

| Where                                            | What                                                                          |
| ------------------------------------------------ | ----------------------------------------------------------------------------- |
| `docs/snippets/<id>/`, or `<id>-<variant>/`      | the configuration that the documentation shows and the tests run              |
| `e2e/<id>/tool.test.ts`                          | its tests                                                                     |
| `e2e/<id>/versions.json`                         | the versions of the tools its tests install, if any. Renovate updates them    |
| `e2e/<id>/setup.sh`                              | what has to be installed before its tests, if anything                        |
| `e2e/<id>/schema.json`                           | the vendor's schema, if it is validated (`pnpm run schemas:update`)           |

To add one, create those folders and describe it in `site/tools.ts`, which is what the website shows. Its job and its updates need nothing else, and a test fails if one of the two is missing. What several integrations share is in `e2e/lib/`.

Renovate opens one pull request a month with all the updates of these tools (`renovate.json`); Dependabot does the same for the project's own dependencies and actions. Renovate needs the [GitHub app](https://github.com/apps/renovate) installed on the repository.

## Git versions

ts-only supports git 2.0 and later, so it only runs git commands that git 2.0 already had: `rev-parse --git-dir` rather than `--absolute-git-dir` (2.13), for instance. The `Compatibility` workflow (`.github/workflows/compatibility.yml`) builds git 2.0 from source and runs the unit tests on it, runs them on Windows, and installs the packed CLI and runs every command (`e2e/node/check.sh`) on Node.js 18 with git 2.0, on Windows, and on the newest Node.js. The `macOS` workflow does the same there once a week, and by hand from the Actions tab, because GitHub often has no macOS runner free. A newer git command fails there; a new command belongs in `e2e/node/check.sh` too.

## What the user sees

What the user sees has its own tests: `src/ux.test.ts` runs the real CLI in each situation (it passes, it fails, it can't run; in a terminal, in a pipe, in a Git hook) and compares the whole screen, the stream and the exit code. When you change a message, change it there too, and the diff shows how it will look.
