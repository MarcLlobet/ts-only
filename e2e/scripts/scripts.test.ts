// The documented package script.
import { test } from "node:test";
import { json, makeRepo, sh, snippet } from "../lib/repository.ts";
import { assertBlocksJavaScript, install, writePackage } from "../lib/hooks.ts";

test("the package script fails on JavaScript", () => {
  const dir = makeRepo();
  writePackage(dir, json(snippet("scripts")));
  install(dir, "npm");
  assertBlocksJavaScript(dir, () =>
    sh(dir, "git add -A && npm run check:ts-only"),
  );
});
