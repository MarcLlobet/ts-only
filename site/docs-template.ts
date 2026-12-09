import { escapeHtml, relativeUrl, type Heading } from "./docs-build.ts";
import {
  allLinks,
  pageUrl,
  repository,
  sidebar,
  type NavLink,
} from "./docs-config.ts";

export type PageData = {
  title: string;
  description: string;
  path: string;
  html: string;
  headings: Heading[];
};

const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23047857'/%3E%3Ctext x='16' y='23' font-family='monospace' font-size='17' font-weight='700' text-anchor='middle' fill='white'%3ETS%3C/text%3E%3C/svg%3E";

const sidebarHtml = (current: string, href: (to: string) => string): string =>
  sidebar
    .map(({ title, items }) => {
      const links = items
        .map(({ title: label, path }) => {
          const here = path === current ? ' aria-current="page"' : "";
          return `<li><a href="${href(pageUrl(path))}"${here}>${escapeHtml(label)}</a></li>`;
        })
        .join("");
      return `<div class="group"><p class="group-title">${escapeHtml(title)}</p><ul>${links}</ul></div>`;
    })
    .join("");

const tocHtml = (headings: Heading[]): string => {
  const entries = headings.filter(({ level }) => level === 2 || level === 3);
  if (!entries.length) return "";
  const items = entries
    .map(
      ({ level, id, text }) =>
        `<li class="level-${level}"><a href="#${id}">${escapeHtml(text)}</a></li>`,
    )
    .join("");
  return `<nav class="toc" aria-label="On this page"><p class="toc-title">On this page</p><ul>${items}</ul></nav>`;
};

const neighbour = (
  link: NavLink | undefined,
  label: string,
  href: (to: string) => string,
): string =>
  link
    ? `<a class="pager ${label.toLowerCase()}" href="${href(pageUrl(link.path))}"><span>${label}</span><strong>${escapeHtml(link.title)}</strong></a>`
    : "<span></span>";

export const renderDocument = (page: PageData): string => {
  const url = pageUrl(page.path);
  const href = (to: string): string => relativeUrl(url, to);
  const at = allLinks.findIndex(({ path }) => path === page.path);
  const [first] = allLinks;
  const start = href(pageUrl((first as NavLink).path));
  const description = escapeHtml(page.description);

  return `<!doctype html>
<html lang="en" data-root="${href("/")}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(page.title)} | ts-only</title>
    <meta name="description" content="${description}" />
    <meta property="og:title" content="${escapeHtml(page.title)} | ts-only" />
    <meta property="og:description" content="${description}" />
    <meta name="color-scheme" content="light dark" />
    <link rel="icon" href="${FAVICON}" />
    <link rel="stylesheet" href="${href("/base.css")}" />
    <link rel="stylesheet" href="${href("/docs.css")}" />
    <script type="module" src="${href("/site/docs.js")}"></script>
  </head>
  <body>
    <input type="checkbox" id="menu-toggle" class="menu-toggle" aria-label="Show the navigation" />
    <header class="top">
      <div class="top-inner">
        <a class="brand" href="${href("/")}" aria-label="ts-only home">ts-only</a>
        <nav class="top-links" aria-label="Main">
          <a href="${start}" aria-current="page">Docs</a>
          <a href="${href("/")}#demo">Demo</a>
          <a href="${repository}">GitHub</a>
        </nav>
        <button id="search-open" class="search-open" type="button">Search <kbd>/</kbd></button>
        <label for="menu-toggle" class="menu-button">Menu</label>
      </div>
    </header>

    <div class="layout">
      <aside class="sidebar" aria-label="Documentation">${sidebarHtml(page.path, href)}</aside>
      <main class="doc-main">
        <article class="doc">
${page.html}
        </article>
        <footer class="doc-foot">
          <p><a href="${repository}/edit/main/docs${page.path}.md">Edit this page on GitHub</a></p>
          <div class="pagers">${neighbour(allLinks[at - 1], "Previous", href)}${neighbour(allLinks[at + 1], "Next", href)}</div>
        </footer>
      </main>
      <aside class="toc-wrap">${tocHtml(page.headings)}</aside>
    </div>

    <dialog id="search" class="search" aria-label="Search the documentation">
      <form method="dialog" class="search-form">
        <input id="search-input" type="search" placeholder="Search the documentation" autocomplete="off" aria-controls="search-results" />
        <button type="submit" class="search-close" aria-label="Close search">Esc</button>
      </form>
      <ul id="search-results" class="results"></ul>
    </dialog>
  </body>
</html>
`;
};

export const redirectDocument = (to: string): string => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>ts-only documentation</title>
    <meta http-equiv="refresh" content="0; url=${to}" />
    <link rel="canonical" href="${to}" />
  </head>
  <body>
    <p><a href="${to}">Go to the documentation</a></p>
  </body>
</html>
`;
