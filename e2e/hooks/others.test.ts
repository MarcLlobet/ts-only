// Lefthook, simple-git-hooks, pre-commit and the package script, each with its documented configuration.
// HOOKS_TOOL=lefthook limits the run; pre-commit is skipped where Python's pre-commit is not installed.
import { test } from "node:test";
import { available, json, makeRepo, must, sh, snippet } from "../lib.ts";
import { assertBlocksJavaScript, install, writePackage } from "./helpers.ts";

const only = process.env.HOOKS_TOOL;
const run = (tool: string): boolean => !only || only === tool;

test("[lefthook] Lefthook blocks JavaScript on commit", { skip: !run("lefthook") }, () => {
  const dir = makeRepo({
    "lefthook.yml": snippet("lefthook"),
  });
  writePackage(dir);
  install(dir, "npm", { tools: ["lefthook"] });
  must(dir, "npx lefthook install");
  assertBlocksJavaScript(dir);
});

test(
  "[simple-git-hooks] simple-git-hooks blocks JavaScript on commit",
  { skip: !run("simple-git-hooks") },
  () => {
    const dir = makeRepo();
    writePackage(dir, json(snippet("simple-git-hooks")));
    install(dir, "npm", { tools: ["simple-git-hooks"] });
    must(dir, "npx simple-git-hooks");
    assertBlocksJavaScript(dir);
  },
);

test(
  "[pre-commit] pre-commit blocks JavaScript on commit",
  { skip: !run("pre-commit") || (!only && !available("pre-commit")) },
  () => {
    const dir = makeRepo({
      ".pre-commit-config.yaml": snippet("pre-commit"),
    });
    writePackage(dir);
    install(dir, "npm");
    must(dir, "pre-commit install");
    assertBlocksJavaScript(dir);
  },
);

test("[scripts] the package script fails on JavaScript", { skip: !run("script") }, () => {
  const dir = makeRepo();
  writePackage(dir, json(snippet("scripts")));
  install(dir, "npm");
  assertBlocksJavaScript(dir, () =>
    sh(dir, "git add -A && npm run check:ts-only"),
  );
});
