// The documented per-package scripts and the workspace commands that run them all.
// HOOKS_PM=npm,pnpm,yarn limits the run; without it, the managers installed here run.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  available,
  eol,
  json,
  makeRepo,
  must,
  pack,
  sh,
  snippet,
  write,
} from "../lib.ts";
import { install, writePackage, type Manager } from "./helpers.ts";

const PAGE = "guide/monorepos";
const PACKAGES = ["ui", "api"];

const wanted = process.env.HOOKS_PM?.split(",").map((name) => name.trim());
const managers = (["npm", "pnpm", "yarn"] as const).filter((manager) =>
  wanted ? wanted.includes(manager) : available(manager),
);

/** A workspace of two packages using the documented script, with ts-only installed at the root. */
const workspace = (manager: Manager): string => {
  const dir = makeRepo({
    ".gitignore": eol(["node_modules", ".yarn", ".pnp.*"].join("\n")),
    ...(manager === "pnpm" && {
      "pnpm-workspace.yaml": eol(["packages:", "  - packages/*"].join("\n")),
    }),
  });
  writePackage(dir, manager === "pnpm" ? {} : { workspaces: ["packages/*"] });
  PACKAGES.forEach((name) =>
    write(dir, {
      [`packages/${name}/package.json`]: eol(
        JSON.stringify(
          {
            name,
            version: "1.0.0",
            ...json(snippet(PAGE, "packages/ui/package.json")),
          },
          null,
          2,
        ),
      ),
      [`packages/${name}/src/index.ts`]: "export const a = 1;\n",
    }),
  );
  // The workspace commands for yarn are Yarn Berry's (`yarn workspaces foreach`).
  if (manager === "yarn") {
    must(dir, "yarn set version stable");
    must(dir, "echo 'nodeLinker: node-modules' >> .yarnrc.yml");
  }
  // Yarn only puts a workspace's own dependencies on its scripts' PATH, so the docs say to
  // install ts-only in each package there; the others find it at the root.
  if (manager === "yarn") {
    const tarball = pack();
    PACKAGES.forEach((name) =>
      must(dir, `yarn workspace ${name} add --dev ts-only@file:${tarball}`),
    );
  } else install(dir, manager, { flags: manager === "pnpm" ? "-w" : "" });
  return dir;
};

managers.forEach((manager) =>
  test(`workspaces with ${manager}: the aggregated command fails when a package has JavaScript`, () => {
    const dir = workspace(manager);
    const command = snippet(PAGE, manager);
    const check = (): ReturnType<typeof sh> =>
      sh(dir, `git add -A && ${command}`);

    const clean = check();
    assert.equal(clean.status, 0, clean.output);

    write(dir, { "packages/api/src/old.js": "module.exports = 1;\n" });
    const dirty = check();
    assert.notEqual(dirty.status, 0, dirty.output);
    assert.match(dirty.output, /JavaScript file/);
    assert.match(dirty.output, /old\.js/);

    // The root .tsonlyignore still applies to a package.
    write(dir, { ".tsonlyignore": "packages/api/src/old.js\n" });
    const ignored = check();
    assert.equal(ignored.status, 0, ignored.output);
  }),
);
