// Every tool ts-only documents, in one place. The landing page's picker, the
// compatibility page and the end-to-end tests are all built from this list, so
// a tool can't be shown without being verified, or verified without being shown.
import { escapeHtml, slugify } from "./docs-build.ts";
import type { Snippet } from "./snippets.ts";

export type Level =
  "Real tool" | "Same image" | "Same image and schema" | "Schema";

export type Schema = "bitbucket-pipelines" | "azure-pipelines" | "vscode-tasks";

/**
 * A version of a third-party tool the end-to-end test installs. Renovate
 * watches each one (renovate.json, generated from this list) and opens a pull
 * request labelled `integration:<id>` when a new release is out, which runs
 * only that integration's job.
 */
export type Pin = {
  datasource: "npm" | "pypi" | "github-releases";
  name: string;
  version: string;
};

/** What the integration's job installs before its tests, besides Node.js and pnpm. */
export type Setup = "bun" | "python" | "act" | "gitlab-ci-local";

export type Check = {
  level: Level;
  /** What the test does, as the compatibility page says it (Markdown). */
  how: string;
  /** The test files that do it. */
  evidence: string[];
  /** The official schema the configuration is validated against, if any. */
  schema?: Schema;
  /** What its job installs first (see .github/workflows/e2e.yml). */
  setup?: Setup[];
  /** The third-party tools its test installs, at these versions. */
  pins?: Pin[];
};

export type Tool = {
  id: string;
  name: string;
  /** Two or three letters shown in the tile. */
  mark: string;
  group: "CI" | "Git hooks" | "Scripts and editors";
  /** The guide that documents it, and the `## ` heading of its section. */
  page: "ci" | "local";
  heading: string;
  /** The folder in docs/snippets the picker shows. */
  snippet?: string;
  /** For a tool with no file to show: what the picker shows instead. */
  inline?: Snippet;
  check?: Check;
};

export const GROUPS = ["CI", "Git hooks", "Scripts and editors"] as const;

export const TOOLS: Tool[] = [
  {
    id: "github",
    name: "GitHub Actions",
    mark: "GH",
    group: "CI",
    page: "ci",
    heading: "GitHub Actions",
    snippet: "github-actions",
    check: {
      level: "Real tool",
      how: "[`act`](https://github.com/nektos/act) runs the documented workflow with this repository's Action.",
      evidence: ["e2e/providers/github.test.ts"],
      setup: ["act"],
      pins: [{ datasource: "github-releases", name: "nektos/act", version: "v0.2.99" }],
    },
  },
  {
    id: "gitlab",
    name: "GitLab CI",
    mark: "GL",
    group: "CI",
    page: "ci",
    heading: "GitLab CI",
    snippet: "gitlab",
    check: {
      level: "Real tool",
      how: "[`gitlab-ci-local`](https://github.com/firecow/gitlab-ci-local) with Docker.",
      evidence: ["e2e/providers/gitlab.test.ts"],
      setup: ["gitlab-ci-local"],
      pins: [{ datasource: "npm", name: "gitlab-ci-local", version: "4.78.0" }],
    },
  },
  {
    id: "circleci",
    name: "CircleCI",
    mark: "CC",
    group: "CI",
    page: "ci",
    heading: "CircleCI",
    snippet: "circleci",
    check: {
      level: "Same image",
      how: "The commands run in `cimg/node:lts`. The current CircleCI CLI can't run a job locally.",
      evidence: ["e2e/providers/images.test.ts"],
    },
  },
  {
    id: "bitbucket",
    name: "Bitbucket",
    mark: "BB",
    group: "CI",
    page: "ci",
    heading: "Bitbucket Pipelines",
    snippet: "bitbucket",
    check: {
      level: "Same image and schema",
      how: "There is no official local runner. The commands run in `node:24`, and the config is validated.",
      evidence: ["e2e/providers/images.test.ts", "e2e/schemas/schemas.test.ts"],
      schema: "bitbucket-pipelines",
    },
  },
  {
    id: "azure",
    name: "Azure Pipelines",
    mark: "AZ",
    group: "CI",
    page: "ci",
    heading: "Azure Pipelines",
    snippet: "azure",
    check: {
      level: "Same image and schema",
      how: "There is no official local runner. `node:24` stands in for the hosted agent, and the config is validated.",
      evidence: ["e2e/providers/images.test.ts", "e2e/schemas/schemas.test.ts"],
      schema: "azure-pipelines",
    },
  },
  {
    id: "jenkins",
    name: "Jenkins",
    mark: "JK",
    group: "CI",
    page: "ci",
    heading: "Jenkins",
    snippet: "jenkins",
    check: {
      level: "Same image",
      how: "No schema exists for a `Jenkinsfile`. The commands run in `node:24`.",
      evidence: ["e2e/providers/images.test.ts"],
    },
  },
  {
    id: "other-ci",
    name: "Any other CI",
    mark: "…",
    group: "CI",
    page: "ci",
    heading: "Any other CI",
    inline: { file: "Any CI step", code: "npx ts-only\n" },
  },
  {
    id: "husky",
    name: "Husky",
    mark: "HK",
    group: "Git hooks",
    page: "local",
    heading: "Husky",
    snippet: "husky-npm",
    check: {
      level: "Real tool",
      how: "A real commit, with npm, pnpm, Yarn 1 and Bun.",
      evidence: ["e2e/hooks/husky.test.ts"],
      setup: ["bun"],
      pins: [{ datasource: "npm", name: "husky", version: "9.1.7" }],
    },
  },
  {
    id: "lint-staged",
    name: "lint-staged",
    mark: "LS",
    group: "Git hooks",
    page: "local",
    heading: "lint-staged",
    snippet: "lint-staged",
    check: {
      level: "Real tool",
      how: "Called from a Husky hook. It only runs ts-only when a JavaScript file is staged.",
      evidence: ["e2e/hooks/lint-staged.test.ts"],
      pins: [
        { datasource: "npm", name: "lint-staged", version: "17.7.0" },
        { datasource: "npm", name: "husky", version: "9.1.7" },
      ],
    },
  },
  {
    id: "lefthook",
    name: "Lefthook",
    mark: "LH",
    group: "Git hooks",
    page: "local",
    heading: "Lefthook",
    snippet: "lefthook",
    check: {
      level: "Real tool",
      how: "A real commit.",
      evidence: ["e2e/hooks/lefthook.test.ts"],
      pins: [{ datasource: "npm", name: "lefthook", version: "2.3.2" }],
    },
  },
  {
    id: "simple-git-hooks",
    name: "simple-git-hooks",
    mark: "SG",
    group: "Git hooks",
    page: "local",
    heading: "simple-git-hooks",
    snippet: "simple-git-hooks",
    check: {
      level: "Real tool",
      how: "A real commit.",
      evidence: ["e2e/hooks/simple-git-hooks.test.ts"],
      pins: [{ datasource: "npm", name: "simple-git-hooks", version: "2.14.0" }],
    },
  },
  {
    id: "pre-commit",
    name: "pre-commit",
    mark: "PC",
    group: "Git hooks",
    page: "local",
    heading: "pre-commit",
    snippet: "pre-commit",
    check: {
      level: "Real tool",
      how: "A real commit, with `pre-commit` installed from PyPI.",
      evidence: ["e2e/hooks/pre-commit.test.ts"],
      setup: ["python"],
      pins: [{ datasource: "pypi", name: "pre-commit", version: "4.7.0" }],
    },
  },
  {
    id: "scripts",
    name: "Package scripts",
    mark: "PS",
    group: "Scripts and editors",
    page: "local",
    heading: "Package scripts",
    snippet: "scripts",
    check: {
      level: "Real tool",
      how: "`npm run check:ts-only`.",
      evidence: ["e2e/hooks/scripts.test.ts"],
    },
  },
  {
    id: "vscode",
    name: "VS Code",
    mark: "VS",
    group: "Scripts and editors",
    page: "local",
    heading: "VS Code",
    snippet: "vscode",
    check: {
      level: "Schema",
      how: "An editor task, so it is validated and not run.",
      evidence: ["e2e/schemas/schemas.test.ts"],
      schema: "vscode-tasks",
    },
  },
];

/** Checked, but not something the landing page offers a tile for. */
export const WORKSPACES = {
  id: "workspaces",
  name: "Workspaces",
  check: {
    level: "Real tool",
    how: "The aggregated command with npm, pnpm and Yarn 4 in a small monorepo.",
    evidence: ["e2e/hooks/monorepo.test.ts"],
  } satisfies Check,
};

// ---- the end-to-end jobs and what they found ------------------------------

/**
 * One job of the E2E workflow. Its id is the one thread through everything: the
 * snippet folder, the prefix of its tests' names (`[husky] …`), the job, the
 * Renovate label `integration:<id>` and its result on the website.
 */
export type Integration = { id: string; name: string; check: Check };

/** The tests whose claims several integrations share, such as what each image includes. */
export const SHARED: Integration = {
  id: "shared",
  name: "Shared claims",
  check: {
    level: "Same image",
    how: "What the images include, and that the schemas reject a broken config.",
    evidence: ["e2e/providers/images.test.ts", "e2e/schemas/schemas.test.ts"],
  },
};

/** Every integration with a check, in the order the pages list them. */
export const INTEGRATIONS: Integration[] = [
  ...TOOLS.flatMap(({ id, name, check }) => (check ? [{ id, name, check }] : [])),
  WORKSPACES,
];

/** The version every test installs of a pinned third-party package. */
export const pinnedVersion = (name: string): string => {
  const pin = INTEGRATIONS.flatMap(({ check }) => check.pins ?? []).find(
    (candidate) => candidate.name === name,
  );
  if (!pin) throw new Error(`${name} is not pinned in site/tools.ts`);
  return pin.version;
};

/** What one integration's job did, as the E2E workflow's report records it. */
export type JobResult = {
  status: string;
  url: string;
  finishedAt: string;
  /** The pinned versions it tested, package → version. */
  versions: Record<string, string>;
};

/** The E2E run's results file (e2e-results.json): integration id → its job. */
export type Results = { run: string; integrations: Record<string, JobResult> };

const OUTCOMES: Record<string, string> = {
  success: "✅ Passed",
  failure: "❌ Failed",
};

const outcome = ({ status }: JobResult): string => {
  const [first = "", ...rest] = status;
  return OUTCOMES[status] ?? `⚪ ${first.toUpperCase()}${rest.join("")}`;
};

const testedWith = ({ versions }: JobResult): string =>
  Object.entries(versions)
    .map(([name, version]) => `${name} ${version}`)
    .join(", ");

/** An integration's last run, in Markdown: outcome, date (linking to its job), and the versions. */
export const lastRun = (id: string, results?: Results): string => {
  const result = results?.integrations[id];
  if (!result) return "Not run yet";
  const versions = testedWith(result);
  return `${outcome(result)} [${result.finishedAt.slice(0, 10)}](${result.url})${versions ? ` with ${versions}` : ""}`;
};

/** The same, in HTML, for the landing page's picker. */
const lastRunHtml = (id: string, results?: Results): string => {
  const result = results?.integrations[id];
  if (!result) return "";
  const versions = testedWith(result);
  return `<p class="note tool-run"><a href="${escapeHtml(result.url)}">${outcome(result)} on ${escapeHtml(result.finishedAt.slice(0, 10))}</a>${versions ? ` with ${escapeHtml(versions)}` : ""}</p>`;
};

// ---- the compatibility page ---------------------------------------------

const row = (
  { id, name, check: { level, how } }: Integration,
  results?: Results,
): string => `| ${name} | ${level} | ${how} | ${lastRun(id, results)} |`;

const rowsOf = (group: (typeof GROUPS)[number], results?: Results): string[] =>
  TOOLS.flatMap(({ id, name, group: of, check }) =>
    of === group && check ? [row({ id, name, check }, results)] : [],
  );

const TABLES: Record<string, (results?: Results) => string[]> = {
  ci: (results) => rowsOf("CI", results),
  local: (results) => [
    ...rowsOf("Git hooks", results),
    row(WORKSPACES, results),
    ...rowsOf("Scripts and editors", results),
  ],
};

/** `ci` or `local`: the table of tools in that part of the compatibility page. */
export const compatibilityTable = (name: string, results?: Results): string => {
  const rows = TABLES[name];
  if (!rows) throw new Error(`No table "${name}" in the tools data`);
  return [
    "| Tool | Verified by | How | Last run |",
    "| --- | --- | --- | --- |",
    ...rows(results),
  ].join("\n");
};

// ---- the landing page's picker ------------------------------------------

/** What the picker shows for a tool: its snippet file, or the inline one. */
export const shown = (tool: Tool, read: (id: string) => Snippet): Snippet => {
  const { snippet, inline } = tool;
  if (inline) return inline;
  if (!snippet) throw new Error(`${tool.name} has nothing to show`);
  return read(snippet);
};

const tile = (tool: Tool, selected: boolean): string =>
  `<div class="tool-item"><input class="tool-radio" type="radio" name="tool" id="tool-${tool.id}"${selected ? " checked" : ""}><label class="tool" for="tool-${tool.id}"><span class="tool-mark" aria-hidden="true">${escapeHtml(tool.mark)}</span><span class="tool-name">${escapeHtml(tool.name)}</span></label>`;

const panel = (tool: Tool, { file, code }: Snippet, results?: Results): string =>
  `<div class="tool-panel card">
  <p class="tool-file"><span>${escapeHtml(tool.name)}</span> <code>${escapeHtml(file)}</code></p>
  <div class="code"><pre id="tool-code-${tool.id}"><code>${escapeHtml(code.replace(/\n$/, ""))}</code></pre><button class="copy" type="button" data-copy="tool-code-${tool.id}" hidden>Copy</button></div>
  <p class="note"><a href="./docs/integrations/${tool.page}/#${slugify(tool.heading)}">Full ${escapeHtml(tool.name)} guide</a></p>
  ${lastRunHtml(tool.id, results)}
</div></div>`;

/**
 * The picker, with no script: every tool is a radio button, and the panel
 * after the checked one is the one that CSS shows.
 */
export const renderTools = (
  read: (id: string) => Snippet,
  results?: Results,
): string => {
  const [first] = TOOLS;
  const items = GROUPS.flatMap((group) => [
    `<h3 class="tool-group">${escapeHtml(group)}</h3>`,
    ...TOOLS.filter((tool) => tool.group === group).map(
      (tool) =>
        tile(tool, tool === first) + panel(tool, shown(tool, read), results),
    ),
  ]);
  return `<div class="tools" role="radiogroup" aria-label="Your tool">
${items.join("\n")}
</div>`;
};
