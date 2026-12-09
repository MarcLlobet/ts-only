// The landing's "Works with" picker: every tool points at a real section of the
// guides, shows that section's snippet, and every documented tool is in it.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { anchor, GROUPS, renderTools, snippet, TOOLS } from "./tools.ts";

const guides = {
  ci: fs.readFileSync("docs/integrations/ci.md", "utf8"),
  local: fs.readFileSync("docs/integrations/local.md", "utf8"),
};

const headings = (markdown: string): string[] =>
  [...markdown.matchAll(/^## (.+)$/gm)].map(([, title = ""]) => title);

test("every tool the guides document is in the picker", () => {
  const documented = [
    ...headings(guides.ci),
    ...headings(guides.local).filter((title) => title !== "Keep it fast"),
  ];
  const missing = documented.filter(
    (title) => !TOOLS.some(({ heading }) => heading === title),
  );
  assert.deepEqual(missing, []);
});

test("every tool has a known group, a unique id and a short mark", () => {
  const ids = TOOLS.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  TOOLS.forEach(({ name, group, mark }) => {
    assert.ok(GROUPS.includes(group as (typeof GROUPS)[number]), name);
    assert.ok(mark.length <= 3, `${name}: mark "${mark}" is too long`);
  });
});

test("each snippet comes from the tool's section and runs ts-only", () => {
  TOOLS.forEach((tool) => {
    const { file, code } = snippet(guides[tool.page], tool);
    assert.ok(file, `${tool.name}: no file name`);
    assert.match(code, /ts-only/, `${tool.name}: the snippet doesn't run it`);
  });
});

test("the GitHub tile shows the Action workflow from the guide", () => {
  const github = TOOLS.find(({ id }) => id === "github");
  assert.ok(github);
  const { file, code } = snippet(guides.ci, github);
  assert.equal(file, ".github/workflows/ts-only.yml");
  assert.match(code, /uses: MarcLlobet\/ts-only@v2/);
});

test("links point at heading ids the docs generate", () => {
  assert.equal(anchor("GitHub Actions"), "github-actions");
  assert.equal(anchor("VS Code"), "vs-code");
  assert.equal(anchor("simple-git-hooks"), "simple-git-hooks");
});

test("the HTML has one panel per tool, only the first visible, all escaped", () => {
  const html = renderTools(guides);
  const panels = html.match(/class="tool-panel/g) ?? [];
  const hidden = html.match(/ hidden>/g) ?? [];
  assert.equal(panels.length, TOOLS.length);
  assert.equal(hidden.length, TOOLS.length - 1);
  assert.equal(
    (html.match(/aria-pressed="true"/g) ?? []).length,
    1,
    "one tile is selected",
  );
  assert.ok(!/<pre[^>]*><code>[^<]*<(?!\/code>)/.test(html), "code is escaped");
});

test("a guide without the section fails the build loudly", () => {
  const [first] = TOOLS;
  assert.ok(first);
  assert.throws(() => snippet("# Nothing here", first), /No "## /);
});
