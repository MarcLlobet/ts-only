# Changelog

## v2.6.0 (2026-12-22)

### Features

- Add ts-only/eslint, an ESLint rule that marks JavaScript files, in one line ([#65](https://github.com/MarcLlobet/ts-only/pull/65))

### Other changes

- Test:source and test:package scripts, in bash ([#67](https://github.com/MarcLlobet/ts-only/pull/67))

## v2.5.0 (2026-12-16)

### Features

- Output UX with PASS, FAIL, a summary and unused files ([#59](https://github.com/MarcLlobet/ts-only/pull/59))

### Other changes

- One Main workflow for merges: checks, then release, then Pages ([#57](https://github.com/MarcLlobet/ts-only/pull/57))
- A preview of the website for each pull request that changes it ([#62](https://github.com/MarcLlobet/ts-only/pull/62))
- Update the development dependencies and pnpm ([#60](https://github.com/MarcLlobet/ts-only/pull/60))
- One folder per integration, and a pull request runs only those it changes ([#61](https://github.com/MarcLlobet/ts-only/pull/61))
- MacOS runs only by hand, and no longer holds up a release ([#63](https://github.com/MarcLlobet/ts-only/pull/63))

## v2.4.0 (2026-12-10)

### Features

- Add --help and --version; test every system, Node.js and git; one E2E job per integration ([#51](https://github.com/MarcLlobet/ts-only/pull/51))

## v2.3.3 (2026-12-10)

### Fixes

- Install the agent skill from a CRLF SKILL.md ([#40](https://github.com/MarcLlobet/ts-only/pull/40))

### Other changes

- Newest setup-python and Python, and quiet checkout's hint ([#39](https://github.com/MarcLlobet/ts-only/pull/39))
- Configure Renovate ([#38](https://github.com/MarcLlobet/ts-only/pull/38))

## v2.3.2 (2026-12-10)

### Fixes

- Add the logo, use its blue as accent, improve package metadata ([#37](https://github.com/MarcLlobet/ts-only/pull/37))

## v2.3.1 (2026-12-10)

### Fixes

- Go by what git tracks, not by what is on disk ([#35](https://github.com/MarcLlobet/ts-only/pull/35))

### Other changes

- A shorter README that says what ts-only is ([#33](https://github.com/MarcLlobet/ts-only/pull/33))

## v2.3.0 (2026-12-10)

### Features

- Install the agent skill with npx ts-only --install-skill ([#29](https://github.com/MarcLlobet/ts-only/pull/29))

### Other changes

- Simplify the workflows: one setup action, each job only what it needs ([#31](https://github.com/MarcLlobet/ts-only/pull/31))
- List skip: changes in the next release's notes ([#32](https://github.com/MarcLlobet/ts-only/pull/32))

## v2.2.1 (2026-12-10)

### Fixes

- Leave the unused dist/action.js out of the npm package ([#28](https://github.com/MarcLlobet/ts-only/pull/28))

### Other changes

- Show the package size, measured on every site build ([#30](https://github.com/MarcLlobet/ts-only/pull/30))
- Pick your tool on the landing; test the CLI on Node 18–26 ([#27](https://github.com/MarcLlobet/ts-only/pull/27))

## v2.2.0 (2026-12-09)

### Features

- Fail when a .tsonlyignore line matches no JavaScript file ([#26](https://github.com/MarcLlobet/ts-only/pull/26))

### Other changes

- A skill, llms.txt and a docs page for AI agents ([#22](https://github.com/MarcLlobet/ts-only/pull/22))
- Show which tools are supported, and how each one is verified ([#24](https://github.com/MarcLlobet/ts-only/pull/24))
- End-to-end tests for the documented integrations, split from pnpm test ([#23](https://github.com/MarcLlobet/ts-only/pull/23))
- Website with a live demo and full documentation ([#16](https://github.com/MarcLlobet/ts-only/pull/16))

## v2.1.0 (2026-12-09)

### Features

- Smarter hints, several paths, --init, real git errors and a packed-CLI smoke test ([#15](https://github.com/MarcLlobet/ts-only/pull/15))

## v2.0.0 (2026-10-31)

### Breaking changes

- .tsonlyignore instead of options; path as the only parameter ([#13](https://github.com/MarcLlobet/ts-only/pull/13))

## v1.1.0 (2026-10-31)

### Features

- GitHub Action with scope, shared config and automatic releases ([#1](https://github.com/MarcLlobet/ts-only/pull/1))
- Respect .gitignore, usage examples in README, dependency updates ([#11](https://github.com/MarcLlobet/ts-only/pull/11))
