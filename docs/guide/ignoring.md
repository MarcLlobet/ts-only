---
title: The .tsonlyignore file
description: Keep files that have to stay JavaScript out of the check, with the syntax you know from .gitignore.
---

# The .tsonlyignore file

Files that have to stay JavaScript go in a `.tsonlyignore` file. It works exactly like `.gitignore`: the same patterns, `!` to re-include, and you can put one in any folder.

```gitignore [.tsonlyignore]
# Generated or vendored code
public/vendor/

# Config files that tools still require as JavaScript
*.config.cjs

# Everything in legacy/ except the file that is already being migrated
legacy/*
!legacy/router.js
```

## Patterns

| Pattern                             | Matches                                                                                                                          |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `vendor/`                           | Any folder named `vendor`, at any depth, and everything in it.                                                                   |
| `public/vendor/`                    | Only `public/vendor`, counting from the folder that holds the `.tsonlyignore`. A pattern with a slash in the middle is anchored. |
| `/deploy.js`                        | Only `deploy.js` in the folder that holds the `.tsonlyignore`.                                                                   |
| `*.config.cjs`                      | Every `.config.cjs` file, anywhere.                                                                                              |
| `legacy/*` then `!legacy/router.js` | Everything in `legacy` except `router.js`.                                                                                       |
| `# comment`                         | Nothing. It is a comment.                                                                                                        |

Start a pattern with `/` to anchor a single name to the folder of the `.tsonlyignore`. `npx ts-only --init` writes anchored paths, so a file with the same name elsewhere is still checked.

## Commit it

Commit the `.tsonlyignore` like any other file. If your `.gitignore` matches it, ts-only fails with an error (exit code `2`), because a CI checkout wouldn't have it and the files it lists would fail there. See [Troubleshooting](/guide/troubleshooting#tsonlyignore-is-ignored-by-git).

## Several files in one repository

You can put a `.tsonlyignore` in any folder, and its patterns apply to that folder and below. That is handy in a [monorepo](/guide/monorepos), where each package decides about its own exceptions.

## Lines that match nothing

A line that doesn't match any JavaScript file is a mistake waiting to happen: the file was converted, renamed or deleted, and the exception stayed. ts-only reports it as an error, and tells you which line to delete:

```text
🚨 1 unused line in .tsonlyignore:
  .tsonlyignore:3: /src/legacy.js matches no JavaScript file. Delete the line.
```

This keeps the file honest: after [`--init`](/guide/adopting), the lines left are exactly the JavaScript that remains.

- A line counts as unused when it ignores no tracked JavaScript file. A folder that now holds only TypeScript is unused too.
- Comments, blank lines and `!` lines are not checked.
- If you check only some folders, ts-only only looks at the `.tsonlyignore` files inside them.

## What it does not do

- It only affects ts-only. It doesn't change what git tracks or what your other tools see.
- It doesn't hide a file from git. A file that git tracks is checked even if your `.gitignore` also matches it.
- It doesn't turn the check off for a folder you mention by accident. Anchor patterns with `/` when you can.

::: tip
Review changes to `.tsonlyignore` as you would review a lint-rule exemption. A new line there is a new JavaScript file in your project.
:::
