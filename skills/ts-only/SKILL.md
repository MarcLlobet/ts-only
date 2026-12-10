---
name: ts-only
description: Keep a repository TypeScript-only with ts-only. Use when a project wants no JavaScript files, before finishing a change that adds or renames files, when CI reports "JavaScript file found" or "JavaScript files found", or when adopting ts-only in an existing repository.
---

# ts-only

ts-only fails when a git repository contains `.js`, `.jsx`, `.mjs` or `.cjs` files. It only looks at files git tracks, and skips what a `.tsonlyignore` lists.

## When to use it

- The repository wants TypeScript only (it has a `.tsonlyignore`, a ts-only CI step or hook, or the user says so).
- Before you finish a change that adds, renames or generates files: run the check.
- CI or a hook reports `JavaScript file found` or `JavaScript files found`.
- Never create a `.js`, `.jsx`, `.mjs` or `.cjs` file in such a repository. Write `.ts`, `.tsx`, `.mts` or `.cts`.

## Commands

```sh
npx ts-only                       # the whole repository
npx ts-only apps/web packages/ui  # only these folders or files
npx ts-only --init                # write a .tsonlyignore listing every JavaScript file there is
```

New files must be `git add`ed first: untracked files are not checked.

Exit codes: `0` clean, `1` JavaScript found, `2` it could not run (the reason follows `ts-only: `).

Each finding names the TypeScript name to use: `.js` to `.ts`, `.jsx` to `.tsx`, `.mjs` to `.mts`, `.cjs` to `.cts`.

## Fixing a finding

1. Rename with git, to keep history: `git mv src/legacy.js src/legacy.ts`.
2. Fix what the rename breaks: imports of the file, `package.json` fields (`main`, `bin`, `exports`, scripts) and config that names it. Follow the import style the project already uses.
3. Make it type-check: add types, or a narrow `// @ts-expect-error` with a reason. Do not loosen `tsconfig` to hide errors.
4. Config files (`vite.config.js`, `eslint.config.js`, ...): rename to `.ts` or `.mts`. The tool must be able to load it:
   - ESLint needs the `jiti` package to read `eslint.config.ts`.
   - Node 22.18 or later runs `.ts` scripts directly. Older Node needs a loader such as `tsx`.
5. Run `npx ts-only` again, then the project's own lint, type check and tests.

## When not to convert

Generated or vendored files that must stay JavaScript (for example `public/mockServiceWorker.js`, minified bundles, files copied from a vendor) belong in `.tsonlyignore`, which uses `.gitignore` syntax. Anchor the path so it matches only that file:

```text
/public/mockServiceWorker.js
```

Rules:

- Never edit `.tsonlyignore` only to make a failure go away.
- Do delete the lines ts-only reports as unused (`.tsonlyignore:3: ... matches no JavaScript file`): they point at files that were converted, renamed or removed. When you convert a file, delete its line in the same change.
- Ask the user before ignoring hand-written code. Generated or vendored files you may ignore, and say so in your summary.
- Prefer converting. Ignoring is for files that cannot be TypeScript.

## Adopting it in an existing repository

1. Run `npx ts-only --init` and commit the `.tsonlyignore`. It lists today's JavaScript, so the check passes and stops new JavaScript from entering.
2. Add `npx ts-only` to CI or a pre-commit hook.
3. Convert gradually: rename a file, delete its line from `.tsonlyignore`, in the same commit.

`--init` exits `2` and changes nothing if a `.tsonlyignore` exists.

## Troubleshooting

- `is not inside a git repository`: run it from inside the project; in CI run checkout first.
- `git is not installed`: slim images such as `node:24-slim` have no git. Install it or use a full image.
- `git failed: ... dubious ownership`: run `git config --global --add safe.directory "$PWD"`.
- `does not exist`: a path you passed is wrong; paths are relative to the current folder.
- `.tsonlyignore is ignored by git`: remove it from `.gitignore` and commit it; CI would not see it otherwise.
- A JavaScript file is not reported: it is untracked (`git add` it), a `.tsonlyignore` matches it, or its extension is not JavaScript.

## Documentation

- [Getting started](https://marcllobet.github.io/ts-only/docs/guide/getting-started/)
- [Adopting it in an existing codebase](https://marcllobet.github.io/ts-only/docs/guide/adopting/)
- [The .tsonlyignore file](https://marcllobet.github.io/ts-only/docs/guide/ignoring/)
- [Troubleshooting](https://marcllobet.github.io/ts-only/docs/guide/troubleshooting/)
- [CLI reference](https://marcllobet.github.io/ts-only/docs/reference/cli/)
- All pages as one text file: <https://marcllobet.github.io/ts-only/llms-full.txt>
