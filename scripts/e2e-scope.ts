// Which integrations a pull request has to test: only those that what it
// changes can break. ts-only itself, or what every test uses, can break them all.
import { INTEGRATIONS, SHARED } from "../site/tools.ts";

const ALL = [...INTEGRATIONS, SHARED];
const EVERY_ID = ALL.map(({ id }) => id);

/** The integrations whose tests are in a file that `matches`. */
const withEvidence = (matches: (file: string) => boolean): string[] =>
  ALL.filter(({ check }) => check.evidence.some(matches)).map(({ id }) => id);

/** A snippet folder is named after its integration (`husky-npm`), but for this one. */
const snippetOwner = (folder: string): string[] =>
  folder === "monorepo-package"
    ? ["workspaces"]
    : EVERY_ID.filter((id) => folder === id || folder.startsWith(`${id}-`));

const schemaUsers = (schema: string): string[] => [
  ...ALL.filter(({ check }) => check.schema === schema).map(({ id }) => id),
  SHARED.id,
];

type Rule = [pattern: RegExp, ids: (name: string, file: string) => string[]];

// The first rule that matches a file decides. A file with no rule runs them
// all: better a job too many than an integration that breaks unnoticed.
const RULES: Rule[] = [
  [/^docs\/snippets\/([^/]+)\//, snippetOwner],
  [/^e2e\/schemas\/(.+)\.json$/, schemaUsers],
  [/^e2e\/.+\.test\.ts$/, (_, file) => withEvidence((item) => item === file)],
  [/^e2e\/hooks\/helpers\.ts$/, () => withEvidence((item) => item.startsWith("e2e/hooks/"))],
  // Only the GitHub workflow runs the Action. The others run the command.
  [/^(action\.yml|src\/action\.ts)$/, () => ["github"]],
  // The command and what the tests are made of.
  [/^(src\/(?!.+\.test\.ts$)|e2e\/lib\.ts$|site\/(tools|snippets)\.ts$|scripts\/e2e)/, () => EVERY_ID],
  // Has its own workflow, or only text and tests that CI runs.
  [/^(e2e\/node\/|e2e\/schemas\/update\.ts$|docs\/|site\/|skills\/|.+\.md$|.+\.test\.ts$|renovate\.json$)/, () => []],
];

const affectedBy = (file: string): string[] => {
  const rule = RULES.find(([pattern]) => pattern.test(file));
  if (!rule) return EVERY_ID;
  const [pattern, ids] = rule;
  const found = ids(pattern.exec(file)?.at(1) ?? "", file);
  // A snippet, schema or test that no integration claims.
  const claimed = /^(docs\/snippets|e2e\/(hooks|providers|schemas))\//.test(file);
  const known = found.length || !claimed || file === "e2e/schemas/update.ts";
  return known ? found : EVERY_ID;
};

/** Renovate labels its updates, so for them the list of pinned versions is not "everything". */
const LABELLED_FILES = ["site/tools.ts", "renovate.json"];

/**
 * The integrations to run, in the order of site/tools.ts. `labels` are the ids
 * of the pull request's `integration:<id>` labels, which always run, and `files`
 * what it changes.
 */
export const scope = (
  labels: readonly string[],
  files: readonly string[],
): string[] => {
  const rest = labels.length
    ? files.filter((file) => !LABELLED_FILES.includes(file))
    : files;
  const wanted = new Set([...labels, ...rest.flatMap(affectedBy)]);
  return EVERY_ID.filter((id) => wanted.has(id));
};
