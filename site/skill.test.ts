// The skill is documentation an agent will follow, so it is checked like the pages:
// its metadata, its commands against the real CLI, its links, and that it ships.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { parseFrontMatter } from "./docs-build.ts";
import { allLinks, pageUrl } from "./docs-config.ts";
import { SITE } from "./llms-build.ts";

// A git hook exports GIT_DIR and friends, which would point the repo below at the real one.
Object.keys(process.env)
  .filter((name) => name.startsWith("GIT_"))
  // eslint-disable-next-line functional/immutable-data -- the only way to unset an env var
  .forEach((name) => delete process.env[name]);

const FILE = "skills/ts-only/SKILL.md";
const source = fs.readFileSync(FILE, "utf8");
const { data, body } = parseFrontMatter(source);
const [, header = ""] = source.match(/^---\n([\s\S]*?)\n---/) ?? [];
const meta = parseYaml(header) as { name?: string; description?: string };

test("the frontmatter names the skill and says when to use it", () => {
  assert.ok(Object.keys(data).length > 0, "there is frontmatter");
  assert.equal(meta.name, "ts-only");
  assert.ok(meta.description && meta.description.length > 40);
  assert.match(meta.description, /\bUse when\b/);
  assert.ok(source.split("\n").length < 150, "keep the skill short");
});

const commands = [...body.matchAll(/\bnpx ts-only((?: [^\s#`]+)*)/g)].map(
  ([, args = ""]) => args.trim().split(/\s+/).filter(Boolean),
);

test("every command in the skill is accepted by the CLI", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-skill-"));
  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  ["src/app.js", "apps/web/index.ts", "packages/ui/index.ts"].forEach(
    (file) => {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), "");
    },
  );
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["add", "-A"], { cwd: dir });
  assert.ok(commands.length >= 3, "the skill shows several commands");
  commands.forEach((args) => {
    const { status, stderr } = spawnSync("node", [cli, ...args], {
      cwd: dir,
      encoding: "utf8",
    });
    const expected = args.includes("ignore") ? [0, 2] : [0, 1];
    assert.ok(
      expected.includes(status ?? -1),
      `ts-only ${args.join(" ")} exited with ${status}: ${stderr}`,
    );
  });
});

test("every flag in the skill exists in the CLI", () => {
  const flags = new Set(
    commands.flat().filter((argument) => argument.startsWith("--")),
  );
  // Each command reads its own options, so look through every module.
  const cli = fs
    .readdirSync("src")
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .map((file) => fs.readFileSync(path.join("src", file), "utf8"))
    .join("\n");
  assert.ok(commands.some(([command]) => command === "ignore"));
  flags.forEach((flag) =>
    assert.ok(cli.includes(`"${flag}"`), `${flag} is not a CLI flag`),
  );
});

test("the documentation links point to pages that exist", () => {
  const known = new Set(allLinks.map(({ path: p }) => `${SITE}${pageUrl(p)}`));
  const links = [...body.matchAll(/\((https:\/\/[^)\s]+)\)/g)].map(
    ([, url = ""]) => url,
  );
  const docs = links.filter((url) => url.startsWith(`${SITE}/docs/`));
  assert.ok(docs.length >= 3);
  docs.forEach((url) =>
    assert.ok(known.has(url.replace(/#.*/, "")), `${url} is not a docs page`),
  );
  assert.ok(body.includes(`${SITE}/llms-full.txt`));
});

test("package.json ships the skill", () => {
  const { files } = JSON.parse(fs.readFileSync("package.json", "utf8")) as {
    files: string[];
  };
  const [top = ""] = FILE.split("/");
  assert.ok(files.includes(top), `files must include ${top}`);
});
