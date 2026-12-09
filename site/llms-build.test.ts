import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { parseFrontMatter } from "./docs-build.ts";
import { allLinks, pageUrl } from "./docs-config.ts";
import {
  SITE,
  buildLlmsFullTxt,
  buildLlmsTxt,
  type LlmsPage,
} from "./llms-build.ts";

const pages: LlmsPage[] = allLinks.map(({ path }) => {
  const { data, body } = parseFrontMatter(
    fs.readFileSync(`docs${path}.md`, "utf8"),
  );
  return {
    title: data.title ?? "",
    description: data.description ?? "",
    path,
    body,
  };
});

const llms = buildLlmsTxt(pages);
const full = buildLlmsFullTxt(pages);
const expectedUrls = allLinks.map(({ path }) => `${SITE}${pageUrl(path)}`);

test("llms.txt has a title, a summary and one valid link line per page", () => {
  const [title, , summary] = llms.split("\n");
  assert.equal(title, "# ts-only");
  assert.match(summary ?? "", /^> .+/);
  const links = llms.split("\n").filter((line) => line.startsWith("- "));
  links.forEach((line) =>
    assert.match(
      line,
      /^- \[[^\]]+\]\(https:\/\/marcllobet\.github\.io\/ts-only\/docs\/[^)]+\/\): .+/,
    ),
  );
  assert.equal(links.length, pages.length);
});

test("llms.txt lists exactly the pages of the sidebar, in order", () => {
  const urls = [...llms.matchAll(/^- \[[^\]]+\]\(([^)]+)\)/gm)].map(
    ([, url]) => url,
  );
  assert.deepEqual(urls, expectedUrls);
  pages.forEach(({ title, description }) =>
    assert.ok(llms.includes(`[${title}](`) && llms.includes(description)),
  );
});

test("llms-full.txt has every page in order, without front matter", () => {
  const sources = [...full.matchAll(/^Source: (.+)$/gm)].map(([, url]) => url);
  assert.deepEqual(sources, expectedUrls);
  pages.forEach(({ title }) => assert.ok(full.includes(`<!-- ${title} -->`)));
  assert.doesNotMatch(full, /^description: /m);
  assert.doesNotMatch(full, /^title: /m);
  assert.ok(full.includes("# Getting started"));
});

test("llms-full.txt links to pages by absolute URL", () => {
  assert.doesNotMatch(full, /\]\(\/[^)]*\)/);
  assert.ok(full.includes(`](${SITE}/docs/guide/ignoring/)`));
});

test("a page missing from the input is an error", () => {
  assert.throws(() => buildLlmsTxt(pages.slice(1)), /No page was given/);
});
