// pre-commit with the documented configuration. Skipped on a computer without
// Python's pre-commit; in CI its job installs it, so there it has to run.
import process from "node:process";
import { test } from "node:test";
import { available, makeRepo, must, snippet } from "../lib/repository.ts";
import { assertBlocksJavaScript, install, writePackage } from "../lib/hooks.ts";

test(
  "pre-commit blocks JavaScript on commit",
  { skip: !process.env.CI && !available("pre-commit") },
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
