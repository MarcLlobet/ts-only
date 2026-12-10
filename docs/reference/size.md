---
title: Package size
description: What ts-only adds to node_modules, file by file. The numbers are measured every time the site is built.
---

# Package size

ts-only has no dependencies, so what you install is what this page lists. The numbers are measured from `npm pack`, the exact file list npm publishes, every time this site is built from the main branch. They are not written by hand, so they change with the package.

<<< table size

**Size** is the file as it is installed. **Gzip** and **Brotli** are what it would weigh sent compressed. npm downloads one compressed tarball for the whole package.

The agent skill (`skills/ts-only`) is a few Markdown files. They are in the package so you can copy them into a project (see [Use with AI agents](/guide/ai-agents)), and nothing loads them unless you do.
