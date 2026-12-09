---
title: Use with AI agents
description: A skill, an llms.txt and instructions that teach AI coding agents to keep a repository TypeScript-only.
---

# Use with AI agents

AI coding agents write JavaScript by habit. ts-only ships a skill that teaches an agent when to run the check, how to convert a file, and when to ask before ignoring one.

## The skill

The skill is a single file in the npm package, in the Agent Skills format (a `SKILL.md` with a `name` and a `description`):

```text
node_modules/ts-only/skills/ts-only/SKILL.md
```

It is also in the repository, at [`skills/ts-only/SKILL.md`](https://github.com/MarcLlobet/ts-only/blob/main/skills/ts-only/SKILL.md). It covers the commands and exit codes, how to fix each finding, what belongs in `.tsonlyignore`, how to adopt ts-only gradually, and troubleshooting.

## Give it to an agent

There is no installer. Pick one:

- **Claude Code.** Copy the `ts-only` folder into your project's `.claude/skills/`, or into `~/.claude/skills/` for every project:

  ```sh
  mkdir -p .claude/skills
  cp -r node_modules/ts-only/skills/ts-only .claude/skills/
  ```

  This needs ts-only as a dependency. Without it, copy the folder from the repository.
- **Any other agent.** Point it at the path above, or at the file in the repository, and ask it to follow it.

## llms.txt

The documentation is also published as plain text for models:

- [`llms.txt`](https://marcllobet.github.io/ts-only/llms.txt): an index of every page, with a one-line description.
- [`llms-full.txt`](https://marcllobet.github.io/ts-only/llms-full.txt): the full text of every page in one file.

Both are generated from the pages in `docs/` when the site is built.

## Instructions for CLAUDE.md or AGENTS.md

The skill is loaded when it looks relevant. To make the rule always apply, add this to your `CLAUDE.md` or `AGENTS.md`:

```md
## TypeScript only

- This repository is TypeScript only. Never create `.js`, `.jsx`, `.mjs` or `.cjs` files.
- Run `npx ts-only` before you finish a change, and fix what it reports by renaming the file with `git mv`.
- Ask me before adding a hand-written file to `.tsonlyignore`. Generated or vendored files are fine to add.
```
