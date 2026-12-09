// Builds llms.txt and llms-full.txt (https://llmstxt.org) from the pages in docs/.
// Pure functions, so they are tested; scripts/build-site.ts reads and writes the files.
import { pageUrl, sidebar } from "./docs-config.ts";

export const SITE = "https://marcllobet.github.io/ts-only";

export type LlmsPage = {
  title: string;
  description: string;
  path: string;
  body: string;
};

const absolute = (docPath: string): string => `${SITE}${pageUrl(docPath)}`;

const byPath = (pages: LlmsPage[], docPath: string): LlmsPage => {
  const found = pages.find((page) => page.path === docPath);
  if (!found) throw new Error(`No page was given for ${docPath}`);
  return found;
};

/** Links between pages are site-absolute (`/guide/ignoring`); outside the site they need the full URL. */
const absolutizeLinks = (markdown: string): string =>
  markdown.replace(
    /\]\((\/[^)#\s]*)(#[^)\s]*)?\)/g,
    (_, target: string, hash = "") => `](${absolute(target)}${hash})`,
  );

export const buildLlmsTxt = (pages: LlmsPage[]): string => {
  const sections = sidebar.map(({ title, items }) => {
    const lines = items.map(({ path: docPath }) => {
      const { title: pageTitle, description } = byPath(pages, docPath);
      return `- [${pageTitle}](${absolute(docPath)}): ${description}`;
    });
    return [`## ${title}`, "", ...lines].join("\n");
  });
  return [
    "# ts-only",
    "",
    "> A CLI and GitHub Action that fail when JavaScript files appear in a git repository, so it stays TypeScript-only.",
    "",
    sections.flatMap((section) => [section, ""]).join("\n"),
    "",
  ].join("\n");
};

export const buildLlmsFullTxt = (pages: LlmsPage[]): string => {
  const documents = sidebar
    .flatMap(({ items }) => items)
    .map(({ path: docPath }) => {
      const { title, body } = byPath(pages, docPath);
      return [
        `<!-- ${title} -->`,
        `Source: ${absolute(docPath)}`,
        "",
        absolutizeLinks(body.trim()),
      ].join("\n");
    });
  return [
    "# ts-only documentation",
    "",
    "> The full documentation of ts-only, one page after the other.",
    "",
    documents.join(["", "", "---", "", ""].join("\n")),
    "",
  ].join("\n");
};
