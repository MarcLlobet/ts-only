// The compatibility page makes claims, so each one has to point at a test that
// exists, and every tool the guides show has to be on the page.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const read = (file: string): string => fs.readFileSync(file, "utf8");

const compatibility = read("docs/reference/compatibility.md");

type Row = { tool: string; level: string };

const rows: Row[] = compatibility
  .split("\n")
  .filter((line) => /^\| .+ \| .+ \| .+ \|$/.test(line))
  .map((line) => line.split("|").map((cell) => cell.trim()))
  .map(([, tool = "", level = ""]) => ({ tool, level }))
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

/** The test that proves each level. */
const EVIDENCE: Record<string, string[]> = {
  "Real tool": [
    "e2e/hooks",
    "e2e/providers/github.test.ts",
    "e2e/providers/gitlab.test.ts",
  ],
  "Same image": ["e2e/providers/images.test.ts"],
  "Same image and schema": [
    "e2e/providers/images.test.ts",
    "e2e/schemas/schemas.test.ts",
  ],
  Schema: ["e2e/schemas/schemas.test.ts"],
};

test("every tool the guides show is on the compatibility page", () => {
  const missing = documented.filter(
    (title) => !rows.some(({ tool }) => tool.startsWith(title)),
  );
  assert.deepEqual(missing, []);
});

test("every level is one the page explains, and its evidence exists", () => {
  rows.forEach(({ tool, level }) => {
    const files = EVIDENCE[level];
    assert.ok(files, `${tool}: "${level}" is not a level`);
    files.forEach((file) =>
      assert.ok(fs.existsSync(file), `${tool}: ${file} does not exist`),
    );
  });
});

test("the badges point at workflows that exist", () => {
  const workflows = [read("README.md"), compatibility]
    .flatMap((text) => [
      ...text.matchAll(/actions\/workflows\/([\w-]+\.yml)\/badge\.svg/g),
    ])
    .map(([, file = ""]) => file);
  assert.ok(workflows.length >= 3, "the README and the page show the badges");
  workflows.forEach((file) =>
    assert.ok(
      fs.existsSync(`.github/workflows/${file}`),
      `${file} does not exist`,
    ),
  );
});

test("the Node.js test covers the versions package.json and this page promise", () => {
  const { engines } = JSON.parse(read("package.json")) as {
    engines: { node: string };
  };
  const [, oldest = ""] = /^>=(\d+)$/.exec(engines.node) ?? [];
  const [, list = ""] =
    /VERSIONS = \[([\d, ]+)\]/.exec(read("e2e/node/versions.test.ts")) ?? [];
  const tested = list.split(",").map((version) => version.trim());
  const [first] = tested;
  assert.equal(first, oldest, "the test starts at the engines minimum");
  const [, documented = ""] =
    /Node\.js \*\*([\d, and]+)\*\*/.exec(compatibility) ?? [];
  assert.deepEqual(
    documented.split(/, | and /),
    tested,
    "the page lists the tested versions",
  );
});
