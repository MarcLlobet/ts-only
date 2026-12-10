import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { parse as parseYaml } from "yaml";
import {
  createRenderer,
  parseFrontMatter,
  relativeUrl,
  slugify,
} from "./docs-build.ts";
import { allLinks, pageUrl } from "./docs-config.ts";
import { search } from "./docs-search.ts";

const render = await createRenderer();

const pages = allLinks.map(({ path: docPath }) => {
  const source = fs.readFileSync(`docs${docPath}.md`, "utf8");
  const { data, body } = parseFrontMatter(source);
  return { docPath, data, body, ...render(body, pageUrl(docPath)) };
});

const FENCE = /^```(\S*)(?: \[[^\]]+\])?\n([\s\S]*?)\n```$/gm;
const blocks = (language: string): { docPath: string; code: string }[] =>
  pages.flatMap(({ docPath, body }) =>
    [...body.matchAll(FENCE)]
      .filter(([, lang]) => lang === language)
      .map(([, , code = ""]) => ({ docPath, code })),
  );

const walk = (directory: string): string[] =>
  fs
    .readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? walk(path.join(directory, entry.name))
        : [path.join(directory, entry.name)],
    );

test("every page has a title and a description", () => {
  pages.forEach(({ docPath, data }) => {
    assert.ok(data.title, `${docPath} needs a title`);
    assert.ok(data.description, `${docPath} needs a description`);
  });
});

test("the sidebar lists every page in docs/, and nothing else", () => {
  const files = walk("docs")
    .filter((file) => file.endsWith(".md"))
    .map((file) => `/${path.relative("docs", file).replace(/\.md$/, "")}`);
  assert.deepEqual([...files].sort(), allLinks.map(({ path: p }) => p).sort());
});

test("internal links point to a page, and to a heading that exists", () => {
  const headings = new Map(
    pages.map(({ docPath, headings: list }) => [
      docPath,
      new Set(list.map(({ id }) => id)),
    ]),
  );
  pages.forEach(({ docPath, links }) =>
    links.forEach((link) => {
      const [target = "", hash] = link.split("#");
      const ids = headings.get(target);
      assert.ok(ids, `${docPath} links to ${link}, which is not a page`);
      if (hash)
        assert.ok(
          ids.has(hash),
          `${docPath} links to ${link}: no such heading`,
        );
    }),
  );
});

test("heading ids are unique within a page", () => {
  pages.forEach(({ docPath, headings }) => {
    const ids = headings.map(({ id }) => id);
    assert.equal(
      new Set(ids).size,
      ids.length,
      `${docPath} repeats a heading id`,
    );
  });
});

test("the YAML and JSON examples are valid", () => {
  blocks("yaml").forEach(({ docPath, code }) =>
    assert.doesNotThrow(() => parseYaml(code), `${docPath}: invalid YAML`),
  );
  blocks("json").forEach(({ docPath, code }) =>
    assert.doesNotThrow(() => JSON.parse(code), `${docPath}: invalid JSON`),
  );
});

test("the examples only use options the CLI has", () => {
  const flags = blocks("sh")
    .flatMap(({ code }) => code.split("\n"))
    .filter((line) => /(?:^|\s)ts-only(?:\s|$)/.test(line))
    .flatMap((line) => line.match(/\s--[\w-]+/g) ?? [])
    .map((flag) => flag.trim());
  const known = new Set([
    "--init",
    "--migrate",
    "--install-skill",
    "--version",
    "--help",
    "--global",
    "--dir",
    "--force",
    "--save-dev",
    "--dev",
  ]);
  assert.deepEqual(
    flags.filter((flag) => !known.has(flag)),
    [],
  );
});

test("a code group renders tabs that work without JavaScript", () => {
  const { html } = render(
    [
      "::: code-group",
      "",
      "```sh [npm]",
      "npx ts-only",
      "```",
      "",
      "```sh [pnpm]",
      "pnpm dlx ts-only",
      "```",
      "",
      ":::",
    ].join("\n"),
    "/docs/guide/x/",
  );
  assert.equal(html.match(/type="radio"/g)?.length, 2);
  assert.match(html, /data-label="pnpm"/);
  assert.match(html, /<input[^>]+checked/);
});

test("custom heading ids and callouts are rendered", () => {
  const { html, headings } = render(
    [
      "## git failed {#dubious-ownership}",
      "",
      "::: warning Careful",
      "Text",
      ":::",
    ].join("\n"),
    "/docs/guide/x/",
  );
  assert.deepEqual(headings, [
    { level: 2, id: "dubious-ownership", text: "git failed" },
  ]);
  assert.match(html, /<h2 id="dubious-ownership">/);
  assert.match(html, /class="callout warning"/);
  assert.match(html, /Careful/);
});

test("links between pages are relative, so the site works under any base path", () => {
  assert.equal(relativeUrl("/docs/guide/a/", "/docs/guide/b/"), "../b/");
  assert.equal(relativeUrl("/docs/guide/a/", "/base.css"), "../../../base.css");
  assert.equal(relativeUrl("/docs/guide/a/", "/"), "../../../");
  assert.equal(slugify("What it does not do"), "what-it-does-not-do");
});

test("search needs every word, and ranks headings above body text", () => {
  const index = [
    {
      title: "A",
      heading: "Intro",
      url: "/a",
      text: "ignore files with a pattern",
    },
    { title: "B", heading: "Ignore files", url: "/b", text: "other" },
  ];
  assert.deepEqual(
    search(index, "ignore").map(({ url }) => url),
    ["/b", "/a"],
  );
  assert.deepEqual(
    search(index, "ignore pattern").map(({ url }) => url),
    ["/a"],
  );
  assert.deepEqual(search(index, "nothing"), []);
  assert.deepEqual(search(index, "  "), []);
});
