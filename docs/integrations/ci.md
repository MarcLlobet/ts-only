---
title: Continuous integration
description: Run ts-only in GitHub Actions, GitLab CI, CircleCI, Bitbucket Pipelines, Azure Pipelines, Jenkins and any other CI.
---

# Continuous integration

In CI, ts-only is a step that fails the job when it finds JavaScript. It only needs the repository checked out and, for the command line tool, Node.js 18 or later.

Every example below runs the same check: `npx ts-only`. Use whatever your project already uses to run a package binary (`pnpm exec ts-only`, `yarn ts-only`, `bunx ts-only`) if you have it installed.

## GitHub Actions

### With the Action

The Action needs no Node.js setup and no install. It annotates each JavaScript file on the pull request with the fix, and writes a summary on the job page.

```yaml [.github/workflows/ts-only.yml]
name: ts-only

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  ts-only:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: MarcLlobet/ts-only@v2
```

See the [Action reference](/reference/github-action) for its inputs and outputs.

### Block merges

To make a failing check block the merge, require it. In **Settings → Rules → Rulesets**, create or edit a ruleset for your default branch, enable **Require status checks to pass**, and add `ts-only`.

### Pin the version

A tag such as `v2` moves when a new release comes out. To pin an exact version, use the full commit SHA of the release and keep the tag in a comment, so a tool like Dependabot can update it:

```yaml
- uses: MarcLlobet/ts-only@<full-commit-sha> # v2
```

### Only part of the repository

One folder per line:

```yaml
- uses: MarcLlobet/ts-only@v2
  with:
    path: |
      apps/web
      packages/ui
```

### With the command line tool

Use it if you prefer the same command as on your machine, or want it inside a job that already installs Node.js:

```yaml
jobs:
  checks:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npx ts-only
```

### Use the results

The Action sets two outputs: `count` and `files`. For example, to comment only when something was found:

```yaml
- id: ts-only
  uses: MarcLlobet/ts-only@v2
  continue-on-error: true

- if: steps.ts-only.outputs.count != '0'
  run: echo "Found ${{ steps.ts-only.outputs.count }} JavaScript files"
```

## GitLab CI

```yaml [.gitlab-ci.yml]
ts-only:
  image: node:24
  script:
    - npx ts-only
```

The full `node` image includes git. The `-slim` and `-alpine` variants don't, so install it first (for example `apt-get update && apt-get install -y git`).

## CircleCI

```yaml [.circleci/config.yml]
version: 2.1

jobs:
  ts-only:
    docker:
      - image: cimg/node:lts
    steps:
      - checkout
      - run: npx ts-only

workflows:
  checks:
    jobs:
      - ts-only
```

## Bitbucket Pipelines

```yaml [bitbucket-pipelines.yml]
pipelines:
  default:
    - step:
        name: ts-only
        image: node:24
        script:
          - npx ts-only
```

## Azure Pipelines

```yaml [azure-pipelines.yml]
trigger:
  - main

pr:
  - main

pool:
  vmImage: ubuntu-latest

steps:
  - task: NodeTool@0
    inputs:
      versionSpec: 24.x
  - script: npx ts-only
    displayName: ts-only
```

## Jenkins

```groovy [Jenkinsfile]
pipeline {
  agent { docker { image 'node:24' } }
  stages {
    stage('ts-only') {
      steps {
        sh 'npx ts-only'
      }
    }
  }
}
```

## Any other CI

Run `npx ts-only` as a step. It exits with `1` when it finds JavaScript, which every CI treats as a failure, and `2` when it could not run. Two things are worth knowing:

- The checkout must contain a `.git` folder. A shallow clone is fine, because ts-only only reads the list of tracked files.
- If git reports **dubious ownership**, see [Troubleshooting](/guide/troubleshooting#dubious-ownership).
