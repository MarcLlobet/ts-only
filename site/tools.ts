// The "Works with" picker on the landing page. Each tool's snippet is read from
// its section of the integration guides when the site builds, so the landing
// can never show something the guides (and their tests) don't.

export type Page = "ci" | "local";

export type Tool = {
  id: string;
  name: string;
  /** Two or three letters shown in the tile. */
  mark: string;
  group: string;
  page: Page;
  /** The `## ` heading of the tool's section in docs/integrations/<page>.md. */
  heading: string;
  /** Where the snippet goes, when the guide's code block has no file label. */
  file?: string;
};

export type Snippet = { file: string; code: string };

export const GROUPS = ["CI", "Git hooks", "Scripts and editors"] as const;

export const TOOLS: Tool[] = [
  {
    id: "github",
    name: "GitHub Actions",
    mark: "GH",
    group: "CI",
    page: "ci",
    heading: "GitHub Actions",
  },
  {
    id: "gitlab",
    name: "GitLab CI",
    mark: "GL",
    group: "CI",
    page: "ci",
    heading: "GitLab CI",
  },
  {
    id: "circleci",
    name: "CircleCI",
    mark: "CC",
    group: "CI",
    page: "ci",
    heading: "CircleCI",
  },
  {
    id: "bitbucket",
    name: "Bitbucket",
    mark: "BB",
    group: "CI",
    page: "ci",
    heading: "Bitbucket Pipelines",
  },
  {
    id: "azure",
    name: "Azure Pipelines",
    mark: "AZ",
    group: "CI",
    page: "ci",
    heading: "Azure Pipelines",
  },
  {
    id: "jenkins",
    name: "Jenkins",
    mark: "JK",
    group: "CI",
    page: "ci",
    heading: "Jenkins",
  },
  {
    id: "other-ci",
    name: "Any other CI",
    mark: "…",
    group: "CI",
    page: "ci",
    heading: "Any other CI",
    file: "Any CI step",
  },
  {
    id: "husky",
    name: "Husky",
    mark: "HK",
    group: "Git hooks",
    page: "local",
    heading: "Husky",
    file: ".husky/pre-commit",
  },
  {
    id: "lint-staged",
    name: "lint-staged",
    mark: "LS",
    group: "Git hooks",
    page: "local",
    heading: "lint-staged",
  },
  {
    id: "lefthook",
    name: "Lefthook",
    mark: "LH",
    group: "Git hooks",
    page: "local",
    heading: "Lefthook",
  },
  {
    id: "simple-git-hooks",
    name: "simple-git-hooks",
    mark: "SG",
    group: "Git hooks",
    page: "local",
    heading: "simple-git-hooks",
  },
  {
    id: "pre-commit",
    name: "pre-commit",
    mark: "PC",
    group: "Git hooks",
    page: "local",
    heading: "pre-commit",
  },
  {
    id: "scripts",
    name: "Package scripts",
    mark: "PS",
    group: "Scripts and editors",
    page: "local",
    heading: "Package scripts",
  },
  {
    id: "vscode",
    name: "VS Code",
    mark: "VS",
    group: "Scripts and editors",
    page: "local",
    heading: "VS Code",
  },
];

/** The same ids the documentation gives its headings (see slugify in docs-build.ts). */
export const anchor = (heading: string): string =>
  heading
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

const section = (markdown: string, heading: string): string => {
  const [, after = ""] = markdown.split(`\n## ${heading}\n`);
  const [body = ""] = after.split(/\n## /);
  return body;
};

/**
 * The first code block in the tool's section. A section with no code block
 * (like "Any other CI") gets the command itself.
 */
export const snippet = (markdown: string, tool: Tool): Snippet => {
  const body = section(markdown, tool.heading);
  if (!body) throw new Error(`No "## ${tool.heading}" section in the guide`);
  const match = /^```\S*(?: \[([^\]]+)\])?\n([\s\S]*?)\n```$/m.exec(body);
  const [, label = "", code = "npx ts-only"] = match ?? [];
  return { file: tool.file ?? label, code };
};

const escape = (text: string): string =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const tile = (tool: Tool, selected: boolean): string =>
  `<li><button type="button" class="tool" id="tool-${tool.id}" aria-controls="tool-panel-${tool.id}" aria-pressed="${selected}"><span class="tool-mark" aria-hidden="true">${escape(tool.mark)}</span><span class="tool-name">${escape(tool.name)}</span></button></li>`;

const panel = (
  tool: Tool,
  { file, code }: Snippet,
  selected: boolean,
): string =>
  `<div class="tool-panel card" id="tool-panel-${tool.id}" role="region" aria-labelledby="tool-${tool.id}"${selected ? "" : " hidden"}>
  <p class="tool-file"><span>${escape(tool.name)}</span> <code>${escape(file)}</code></p>
  <div class="code"><pre id="tool-code-${tool.id}"><code>${escape(code)}</code></pre><button class="copy" type="button" data-copy="tool-code-${tool.id}">Copy</button></div>
  <p class="note"><a href="./docs/integrations/${tool.page}/#${anchor(tool.heading)}">Full ${escape(tool.name)} guide</a></p>
</div>`;

/** The picker's HTML, given the Markdown of each integration guide. */
export const renderTools = (guides: Record<Page, string>): string => {
  const [first] = TOOLS;
  const selected = (tool: Tool): boolean => tool === first;
  const groups = GROUPS.map(
    (group) =>
      `<div class="tool-group"><h3>${escape(group)}</h3><ul class="tool-list">${TOOLS.filter(
        (tool) => tool.group === group,
      )
        .map((tool) => tile(tool, selected(tool)))
        .join("")}</ul></div>`,
  ).join("\n");
  const panels = TOOLS.map((tool) =>
    panel(tool, snippet(guides[tool.page], tool), selected(tool)),
  ).join("\n");
  return `<div class="tools">
<div class="tool-groups">
${groups}
</div>
${panels}
</div>`;
};
