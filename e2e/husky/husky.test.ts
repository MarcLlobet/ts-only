// Husky v9, with the line the documentation shows for each package manager.
// HOOKS_PM=npm,pnpm limits the run; without it, the managers installed here run.
import { test } from "node:test";
import { available, makeRepo, must, readSnippet, write } from "../lib/repository.ts";
import {
  assertBlocksJavaScript,
  install,
  writePackage,
  type Manager,
} from "../lib/hooks.ts";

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

    // The documented hook for this manager, where the documentation says it goes.
    const { file, code } = readSnippet(`husky-${manager}`);
    write(dir, { [file]: code });

    assertBlocksJavaScript(dir);
  }),
);
