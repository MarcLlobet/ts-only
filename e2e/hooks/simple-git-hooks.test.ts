// simple-git-hooks with the documented configuration.
import { test } from "node:test";
import { json, makeRepo, must, snippet } from "../lib.ts";
import { assertBlocksJavaScript, install, writePackage } from "./helpers.ts";

test("[simple-git-hooks] simple-git-hooks blocks JavaScript on commit", () => {
  const dir = makeRepo();
  writePackage(dir, json(snippet("simple-git-hooks")));
  install(dir, "npm", { tools: ["simple-git-hooks"] });
  must(dir, "npx simple-git-hooks");
  assertBlocksJavaScript(dir);
});
