// The tools data is the one list the landing picker, the compatibility page and
// the end-to-end tests are built from. These tests keep it honest: every tool
// points at a snippet file, a guide section and a test that exist.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { parseFrontMatter, sectionTitles } from "./docs-build.ts";
import { includedSnippets } from "./includes.ts";
import { readSnippet, snippetIds } from "./snippets.ts";
import {
  compatibilityTable,
  GROUPS,
  INTEGRATIONS,
  renderTools,
  SHARED,
  TOOLS,
  WORKSPACES,
} from "./tools.ts";

const guide = (page: "ci" | "local"): string =>
  parseFrontMatter(fs.readFileSync(`docs/integrations/${page}.md`, "utf8"))
    .body;

test("every tool has a known group, a unique id and a short mark", () => {
  const ids = TOOLS.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  TOOLS.forEach(({ name, group, mark }) => {
    assert.ok(GROUPS.includes(group), name);
    assert.ok(mark.length <= 3, `${name}: mark "${mark}" is too long`);
  });
});

test("every tool is a section of its guide, and every section is a tool", () => {
  (["ci", "local"] as const).forEach((page) => {
    const sections = sectionTitles(guide(page)).filter(
      (title) => title !== "Keep it fast",
    );
    const tools = TOOLS.filter((tool) => tool.page === page).map(
      ({ heading }) => heading,
    );
    assert.deepEqual([...tools].sort(), [...sections].sort(), page);
  });
});

test("every tool shows a snippet file that runs ts-only", () => {
  TOOLS.forEach(({ name, snippet, inline }) => {
    const { file, code } = snippet ? readSnippet(snippet) : (inline ?? {});
    assert.ok(file && code, `${name}: nothing to show`);
    assert.match(code, /ts-only/, `${name}: the snippet doesn't run it`);
  });
});

test("every integration has its tests in e2e/<id>/, and every folder is one", () => {
  const folders = fs
    .readdirSync("e2e")
    .filter((folder) => fs.existsSync(`e2e/${folder}/tool.test.ts`));
  const ids = [...INTEGRATIONS, SHARED].map(({ id }) => id);
  assert.deepEqual(new Set(folders), new Set(ids));
});

test("every snippet folder is used by a page of the documentation", () => {
  const used = ["guide/monorepos", "integrations/ci", "integrations/local"]
    .map((page) => fs.readFileSync(`docs/${page}.md`, "utf8"))
    .flatMap(includedSnippets);
  assert.deepEqual(
    snippetIds().filter((id) => !used.includes(id)),
    [],
    "delete the folder or include it in a page",
  );
});

test("a snippet folder holds exactly one file", () => {
  snippetIds().forEach((id) => assert.ok(readSnippet(id).file, id));
  assert.throws(() => readSnippet("no-such-snippet"), /No snippet/);
});

test("the compatibility tables list every checked tool", () => {
  const ci = compatibilityTable("ci");
  const local = compatibilityTable("local");
  TOOLS.filter(({ check }) => check).forEach(({ name, group }) =>
    assert.ok(
      (group === "CI" ? ci : local).includes(`| ${name} |`),
      `${name} is missing`,
    ),
  );
  assert.ok(local.includes(`| ${WORKSPACES.name} |`));
  assert.throws(() => compatibilityTable("nope"), /No table/);
});

test("the picker is plain HTML: one radio and one panel per tool, one checked", () => {
  const html = renderTools(readSnippet);
  const count = (pattern: RegExp): number => (html.match(pattern) ?? []).length;
  assert.equal(count(/type="radio"/g), TOOLS.length);
  assert.equal(count(/class="tool-panel/g), TOOLS.length);
  assert.equal(count(/ checked>/g), 1);
  assert.equal(count(/<script/g), 0);
});

test("the picker escapes what it shows", () => {
  const html = renderTools(() => ({
    file: "a<b>.yml",
    code: "<script>x</script>",
  }));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
});

test("an integration's only test file is tool.test.ts: no other would run", () => {
  const tests = fs
    .readdirSync("e2e", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".test.ts"));
  tests.forEach((file) => assert.equal(path.basename(file), "tool.test.ts", file));
});
