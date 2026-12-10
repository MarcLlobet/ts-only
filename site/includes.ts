// Two directives the documentation uses instead of copying content:
//   <<< snippet <id> [label]   a file from docs/snippets, as a code block
//   <<< table <name>           a table generated from the tools data (tools.ts)
// They are expanded before the Markdown is rendered, indexed or sent to agents.
import path from "node:path";
import type { Snippet } from "./snippets.ts";

export type Includes = {
  snippet: (id: string) => Snippet;
  table: (name: string) => string;
};

const LANGUAGES: Record<string, string> = {
  yml: "yaml",
  yaml: "yaml",
  json: "json",
};

/** The code-block language for a file: by extension, `groovy` for a Jenkinsfile, shell otherwise. */
export const languageOf = (file: string): string => {
  const base = path.posix.basename(file);
  if (base === "Jenkinsfile") return "groovy";
  return LANGUAGES[path.posix.extname(base).slice(1)] ?? "sh";
};

const DIRECTIVE = /^<<< (snippet|table) (\S+)(?: \[([^\]]+)\])?$/gm;

export const expandIncludes = (markdown: string, includes: Includes): string =>
  markdown.replace(
    DIRECTIVE,
    (_, kind: string, name: string, label: string | undefined) => {
      if (kind === "table") return includes.table(name);
      const { file, code } = includes.snippet(name);
      return `\`\`\`${languageOf(file)} [${label ?? file}]
${code.replace(/\n$/, "")}
\`\`\``;
    },
  );

/** The snippet folders a page includes. */
export const includedSnippets = (markdown: string): string[] =>
  [...markdown.matchAll(DIRECTIVE)].flatMap(([, kind, name = ""]) =>
    kind === "snippet" ? [name] : [],
  );
