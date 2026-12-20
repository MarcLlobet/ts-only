export const repository = "https://github.com/MarcLlobet/ts-only";

export type NavLink = { title: string; path: string };
export type NavGroup = { title: string; items: NavLink[] };

/** The sidebar, in reading order. `path` is the page's file under docs/, without `.md`. */
export const sidebar: NavGroup[] = [
  {
    title: "Guide",
    items: [
      { title: "Introduction", path: "/guide/introduction" },
      { title: "Getting started", path: "/guide/getting-started" },
      { title: "Adopting it in an existing codebase", path: "/guide/adopting" },
      { title: "The .tsonlyignore file", path: "/guide/ignoring" },
      { title: "Monorepos", path: "/guide/monorepos" },
      { title: "Use with AI agents", path: "/guide/ai-agents" },
      { title: "Troubleshooting", path: "/guide/troubleshooting" },
    ],
  },
  {
    title: "Integrations",
    items: [
      { title: "Local development", path: "/integrations/local" },
      { title: "Continuous integration", path: "/integrations/ci" },
    ],
  },
  {
    title: "Reference",
    items: [
      { title: "CLI", path: "/reference/cli" },
      { title: "GitHub Action", path: "/reference/github-action" },
      { title: "API and ESLint", path: "/reference/api" },
      { title: "Compatibility", path: "/reference/compatibility" },
      { title: "Package size", path: "/reference/size" },
    ],
  },
];

export const allLinks: NavLink[] = sidebar.flatMap(({ items }) => items);

/** The site-absolute URL of a docs page: `/guide/ignoring` becomes `/docs/guide/ignoring/`. */
export const pageUrl = (path: string): string => `/docs${path}/`;
