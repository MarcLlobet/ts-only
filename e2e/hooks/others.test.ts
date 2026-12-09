// Lefthook, simple-git-hooks, pre-commit and the package script, each with its documented configuration.
// HOOKS_TOOL=lefthook limits the run; pre-commit is skipped where Python's pre-commit is not installed.
import { test } from "node:test";
import { available, eol, json, makeRepo, must, sh, snippet } from "../lib.ts";
import { assertBlocksJavaScript, install, writePackage } from "./helpers.ts";

const PAGE = "integrations/local";
const only = process.env.HOOKS_TOOL;
const run = (tool: string): boolean => !only || only === tool;

test("Lefthook blocks JavaScript on commit", { skip: !run("lefthook") }, () => {
  const dir = makeRepo({
    "lefthook.yml": eol(snippet(PAGE, "lefthook.yml")),
  });
  writePackage(dir);
  install(dir, "npm", { tools: ["lefthook"] });
  must(dir, "npx lefthook install");
  assertBlocksJavaScript(dir);
});

test(
  "simple-git-hooks blocks JavaScript on commit",
  { skip: !run("simple-git-hooks") },
  () => {
    const dir = makeRepo();
    writePackage(dir, json(snippet(PAGE, "package.json", "simple-git-hooks")));
    install(dir, "npm", { tools: ["simple-git-hooks"] });
    must(dir, "npx simple-git-hooks");
    assertBlocksJavaScript(dir);
  },
);

test(
  "pre-commit blocks JavaScript on commit",
  { skip: !run("pre-commit") || (!only && !available("pre-commit")) },
  () => {
    const dir = makeRepo({
      ".pre-commit-config.yaml": eol(snippet(PAGE, ".pre-commit-config.yaml")),
    });
    writePackage(dir);
    install(dir, "npm");
    must(dir, "pre-commit install");
    assertBlocksJavaScript(dir);
  },
);

test("the package script fails on JavaScript", { skip: !run("script") }, () => {
  const dir = makeRepo();
  writePackage(dir, json(snippet(PAGE, "package.json", "check:ts-only")));
  install(dir, "npm");
  assertBlocksJavaScript(dir, () =>
    sh(dir, "git add -A && npm run check:ts-only"),
  );
});
