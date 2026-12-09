// Husky v9, with the line the documentation shows for each package manager.
// HOOKS_PM=npm,pnpm limits the run; without it, the managers installed here run.
import assert from "node:assert/strict";
import { test } from "node:test";
import { available, makeRepo, must, snippet } from "../lib.ts";
import {
  assertBlocksJavaScript,
  install,
  writePackage,
  type Manager,
} from "./helpers.ts";

const PAGE = "integrations/local";

// How each manager runs a locally installed binary (to initialise Husky).
const EXEC: Record<Manager, string> = {
  npm: "npx",
  pnpm: "pnpm exec",
  yarn: "yarn",
  bun: "bunx",
};

const wanted = process.env.HOOKS_PM?.split(",").map((name) => name.trim());
const managers = (Object.keys(EXEC) as Manager[]).filter((manager) =>
  wanted ? wanted.includes(manager) : available(manager),
);

managers.forEach((manager) =>
  test(`Husky with ${manager}: blocks JavaScript on commit`, () => {
    const dir = makeRepo();
    writePackage(dir);
    install(dir, manager, { tools: ["husky"] });
    must(dir, `${EXEC[manager]} husky`);

    // The documented line for this manager, put in the hook with the documented command.
    const line = snippet(PAGE, manager);
    const create = snippet(PAGE, "", "echo ");
    assert.match(create, />> \.husky\/pre-commit$/);
    must(dir, create.replace("npx ts-only", line));

    assertBlocksJavaScript(dir);
  }),
);
