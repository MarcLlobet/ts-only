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
