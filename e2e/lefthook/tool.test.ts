// Lefthook with the documented configuration.
import { test } from "node:test";
import { makeRepo, must, snippet } from "../lib/repository.ts";
import { assertBlocksJavaScript, install, writePackage } from "../lib/hooks.ts";

test("Lefthook blocks JavaScript on commit", () => {
  const dir = makeRepo({
    "lefthook.yml": snippet("lefthook"),
  });
  writePackage(dir);
  install(dir, "npm", { tools: ["lefthook"] });
  must(dir, "npx lefthook install");
  assertBlocksJavaScript(dir);
});
