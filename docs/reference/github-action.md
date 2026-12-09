---
title: GitHub Action
description: Inputs, outputs and what the ts-only Action writes on pull requests and job pages.
---

# GitHub Action

```yaml
- uses: MarcLlobet/ts-only@v2
```

Run it after `actions/checkout`. It runs on the Node.js runtime GitHub provides, so you don't need `setup-node` or an install step. For complete workflow examples, see [Continuous integration](/integrations/ci#github-actions).

## Inputs

| Input  | Default | Description                                                                                                  |
| ------ | ------- | ------------------------------------------------------------------------------------------------------------ |
| `path` | `.`     | The folder or file to check. Put one per line to check several. Files listed in `.tsonlyignore` are skipped. |

```yaml
- uses: MarcLlobet/ts-only@v2
  with:
    path: |
      apps/web
      packages/ui
```

## Outputs

| Output   | Description                                                             |
| -------- | ----------------------------------------------------------------------- |
| `count`  | The number of JavaScript files found.                                   |
| `files`  | A JSON array with their paths.                                          |
| `unused` | The number of lines in a `.tsonlyignore` that match no JavaScript file. |

```yaml
- id: ts-only
  uses: MarcLlobet/ts-only@v2
  continue-on-error: true
- run: echo '${{ steps.ts-only.outputs.files }}'
```

## What it writes

- **An annotation on each file.** On a pull request, every JavaScript file gets an error annotation titled _JavaScript file_, with the same suggestion the CLI prints.
- **An annotation on each unused ignore line.** Each line of a `.tsonlyignore` that matches no JavaScript file gets an error annotation titled _Unused ignore line_, on that line of the file.
- **A job summary.** A table of the files and their fixes, a table of the unused lines, or a confirmation that there is nothing to report.
- **A failed job** when it finds JavaScript or an unused ignore line. Its exit code is `1`. If it can't run (for example, the path does not exist), it prints an error and fails the job too.

## Make it required

To block merges while JavaScript is present, require the check. In **Settings → Rules → Rulesets**, add `ts-only` under **Require status checks to pass**.
