// The compatibility page makes claims, so each one has to point at a test that
// exists, and every tool the guides show has to be on the page.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const read = (file: string): string => fs.readFileSync(file, "utf8");

const compatibility = read("docs/reference/compatibility.md");

type Row = { tool: string; run: string; schema: string };

const rows: Row[] = compatibility
  .split("\n")
  .filter((line) => /^\| .+ \| .+ \| .+ \| .+ \|$/.test(line))
  .map((line) => line.split("|").map((cell) => cell.trim()))
  .map(([, tool = "", run = "", schema = ""]) => ({ tool, run, schema }))
  .filter(
    ({ tool }) =>
      tool !== "Tool" && !tool.startsWith("---") && !tool.startsWith("**"),
  );

const headings = (page: string): string[] =>
  [...read(`docs/${page}.md`).matchAll(/^## (.+)$/gm)].map(
    ([, title = ""]) => title,
  );

const documented = [
  ...headings("integrations/ci").filter((title) => title !== "Any other CI"),
  ...headings("integrations/local").filter((title) => title !== "Keep it fast"),
];

/** The test file that proves a "Run for real" or "Same image" claim, by the start of the tool's name. */
const EVIDENCE: Record<string, string> = {
  "GitHub Actions": "integrations/providers/github.test.ts",
  "GitLab CI": "integrations/providers/gitlab.test.ts",
  CircleCI: "integrations/providers/circleci.test.ts",
  "Package scripts": "integrations/hooks/others.test.ts",
  Husky: "integrations/hooks/husky.test.ts",
  "lint-staged": "integrations/hooks/lint-staged.test.ts",
  Lefthook: "integrations/hooks/others.test.ts",
  "simple-git-hooks": "integrations/hooks/others.test.ts",
  "pre-commit": "integrations/hooks/others.test.ts",
  Workspaces: "integrations/hooks/monorepo.test.ts",
};

const IMAGE_EVIDENCE = "integrations/providers/images.test.ts";
const startsWith = (tool: string, key: string): boolean => tool.startsWith(key);

test("every tool the guides show is on the compatibility page", () => {
  const missing = documented.filter(
    (title) => !rows.some(({ tool }) => startsWith(tool, title)),
  );
  assert.deepEqual(missing, []);
});

test("the columns only use the three allowed values", () => {
  rows.forEach(({ tool, run, schema }) => {
    assert.ok(
      ["✅", "—", "Same image"].includes(run),
      `${tool}: run is "${run}"`,
    );
    assert.ok(["✅", "—"].includes(schema), `${tool}: schema is "${schema}"`);
  });
});

test("every claim of a real run points at a test that exists", () => {
  rows
    .filter(({ run }) => run === "✅")
    .forEach(({ tool }) => {
      const key = Object.keys(EVIDENCE).find((name) => startsWith(tool, name));
      assert.ok(key, `${tool} claims a real run but has no evidence file`);
      assert.ok(
        fs.existsSync(EVIDENCE[key] as string),
        `${EVIDENCE[key]} is missing`,
      );
    });
});

test("every 'same image' claim is backed by the image tests", () => {
  const claims = rows.filter(({ run }) => run === "Same image");
  assert.ok(claims.length > 0);
  assert.ok(fs.existsSync(IMAGE_EVIDENCE));
});

test("every schema claim is backed by the schema tests", () => {
  const claims = rows.filter(({ schema }) => schema === "✅");
  assert.ok(claims.length > 0);
  assert.ok(fs.existsSync("site/schemas.test.ts"));
});

test("the badges point at workflows that exist", () => {
  const workflows = [
    ...[read("README.md"), compatibility].flatMap((text) => [
      ...text.matchAll(/actions\/workflows\/([\w-]+\.yml)\/badge\.svg/g),
    ]),
  ].map(([, file = ""]) => file);
  assert.ok(workflows.length >= 6, "the README and the page show the badges");
  workflows.forEach((file) =>
    assert.ok(
      fs.existsSync(`.github/workflows/${file}`),
      `${file} does not exist`,
    ),
  );
});
