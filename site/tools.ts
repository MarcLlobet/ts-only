// Every tool ts-only documents, in one place. The landing page's picker, the
// compatibility page and the end-to-end tests are all built from this list, so
// a tool can't be shown without being verified, or verified without being shown.
import { escapeHtml, slugify } from "./docs-build.ts";
import type { Snippet } from "./snippets.ts";

export type Level =
  "Real tool" | "Same image" | "Same image and schema" | "Schema";

export type Schema = "bitbucket-pipelines" | "azure-pipelines" | "vscode-tasks";

export type Check = {
  level: Level;
  /** What the test does, as the compatibility page says it (Markdown). */
  how: string;
  /** The test files that do it. */
  evidence: string[];
  /** The official schema the configuration is validated against, if any. */
  schema?: Schema;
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
      evidence: ["e2e/hooks/others.test.ts"],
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
      evidence: ["e2e/hooks/others.test.ts"],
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
      evidence: ["e2e/hooks/others.test.ts"],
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
      evidence: ["e2e/hooks/others.test.ts"],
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
  name: "Workspaces",
  check: {
    level: "Real tool",
    how: "The aggregated command with npm, pnpm and Yarn 4 in a small monorepo.",
    evidence: ["e2e/hooks/monorepo.test.ts"],
  } satisfies Check,
};

// ---- the compatibility page ---------------------------------------------

const row = (name: string, { level, how }: Check): string =>
  `| ${name} | ${level} | ${how} |`;

const rowsOf = (group: (typeof GROUPS)[number]): string[] =>
  TOOLS.flatMap((tool) =>
    tool.group === group && tool.check ? [row(tool.name, tool.check)] : [],
  );

const TABLES: Record<string, () => string[]> = {
  ci: () => rowsOf("CI"),
  local: () => [
    ...rowsOf("Git hooks"),
    row(WORKSPACES.name, WORKSPACES.check),
    ...rowsOf("Scripts and editors"),
  ],
};

/** `ci` or `local`: the table of tools in that part of the compatibility page. */
export const compatibilityTable = (name: string): string => {
  const rows = TABLES[name];
  if (!rows) throw new Error(`No table "${name}" in the tools data`);
  return [
    "| Tool | Verified by | How |",
    "| --- | --- | --- |",
    ...rows(),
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

const panel = (tool: Tool, { file, code }: Snippet): string =>
  `<div class="tool-panel card">
  <p class="tool-file"><span>${escapeHtml(tool.name)}</span> <code>${escapeHtml(file)}</code></p>
  <div class="code"><pre id="tool-code-${tool.id}"><code>${escapeHtml(code.replace(/\n$/, ""))}</code></pre><button class="copy" type="button" data-copy="tool-code-${tool.id}" hidden>Copy</button></div>
  <p class="note"><a href="./docs/integrations/${tool.page}/#${slugify(tool.heading)}">Full ${escapeHtml(tool.name)} guide</a></p>
</div></div>`;

/**
 * The picker, with no script: every tool is a radio button, and the panel
 * after the checked one is the one that CSS shows.
 */
export const renderTools = (read: (id: string) => Snippet): string => {
  const [first] = TOOLS;
  const items = GROUPS.flatMap((group) => [
    `<h3 class="tool-group">${escapeHtml(group)}</h3>`,
    ...TOOLS.filter((tool) => tool.group === group).map(
      (tool) => tile(tool, tool === first) + panel(tool, shown(tool, read)),
    ),
  ]);
  return `<div class="tools" role="radiogroup" aria-label="Your tool">
${items.join("\n")}
</div>`;
};
