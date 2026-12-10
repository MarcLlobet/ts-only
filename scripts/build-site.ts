// Builds the website into _site/: the landing page, the documentation, and the
// search index. The scripts are compiled before this runs (see "build:site").
import fs from "node:fs";
import path from "node:path";
import {
  createRenderer,
  parseFrontMatter,
  relativeUrl,
} from "../site/docs-build.ts";
import { allLinks, pageUrl } from "../site/docs-config.ts";
import { buildLlmsFullTxt, buildLlmsTxt } from "../site/llms-build.ts";
import { redirectDocument, renderDocument } from "../site/docs-template.ts";
import { expandIncludes } from "../site/includes.ts";
import { readSnippet } from "../site/snippets.ts";
import {
  compatibilityTable,
  renderTools,
  type Results,
} from "../site/tools.ts";
import { badges, npmPack, packageSize, sizeTable } from "./size.ts";

const OUT = "_site";

const write = (file: string, content: string): void => {
  fs.mkdirSync(path.dirname(path.join(OUT, file)), { recursive: true });
  fs.writeFileSync(path.join(OUT, file), content);
};

const render = await createRenderer();

const size = packageSize(npmPack(), (file) => fs.readFileSync(file));

// What each integration's last E2E run did, downloaded by the Pages workflow.
// Absent in a local build: the pages then say "Not run yet".
const RESULTS = "_results/e2e-results.json";
const results = fs.existsSync(RESULTS)
  ? (JSON.parse(fs.readFileSync(RESULTS, "utf8")) as Results)
  : undefined;

/** The tables the pages ask for with `<<< table <name>`. */
const table = (name: string): string =>
  name === "size" ? sizeTable(size) : compatibilityTable(name, results);

/** A page's Markdown with its `<<<` directives expanded. */
const load = (docPath: string): ReturnType<typeof parseFrontMatter> => {
  const { data, body } = parseFrontMatter(
    fs.readFileSync(`docs${docPath}.md`, "utf8"),
  );
  return {
    data,
    body: expandIncludes(body, {
      snippet: readSnippet,
      table,
    }),
  };
};

const pages = allLinks.map(({ path: docPath }) => {
  const { data, body } = load(docPath);
  const rendered = render(body, pageUrl(docPath));
  return {
    title: data.title ?? docPath,
    description: data.description ?? "",
    path: docPath,
    ...rendered,
  };
});

pages.forEach((page) =>
  write(`docs${page.path}/index.html`, renderDocument(page)),
);

const [first] = pages;
write(
  "docs/index.html",
  redirectDocument(
    relativeUrl("/docs/", pageUrl((first as (typeof pages)[number]).path)),
  ),
);

write(
  "search-index.json",
  JSON.stringify(
    pages.flatMap(({ title, path: docPath, sections }) =>
      sections.map(({ heading, id, text }) => ({
        title,
        heading,
        url: `${pageUrl(docPath)}${id ? `#${id}` : ""}`,
        text: text.slice(0, 400),
      })),
    ),
  ),
);

const sources = pages.map(({ title, description, path: docPath }) => ({
  title,
  description,
  path: docPath,
  body: load(docPath).body,
}));
write("llms.txt", buildLlmsTxt(sources));
write("llms-full.txt", buildLlmsFullTxt(sources));

write(
  "index.html",
  fs
    .readFileSync("site/index.html", "utf8")
    .replace("<!-- tools -->", renderTools(readSnippet, results)),
);

["base.css", "landing.css", "docs.css", "logo.svg"].forEach((file) =>
  fs.copyFileSync(`site/${file}`, `${OUT}/${file}`),
);

// shields.io reads these for the badges in the README.
Object.entries(badges(size)).forEach(([name, badge]) =>
  write(`size/${name}.json`, JSON.stringify(badge)),
);
