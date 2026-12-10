// The E2E workflow's two ends, built from the integrations in site/tools.ts:
//
//   node scripts/e2e.ts matrix            the jobs to run, as a GitHub Actions matrix
//   node scripts/e2e.ts report jobs.json  what they did, as e2e-results.json
//
// A pull request labelled `integration:<id>` (Renovate's, when that tool has
// a new release) runs only those integrations; anything else runs them all.
// The report is what the website shows next to each integration.
import fs from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { readSnippet } from "../site/snippets.ts";
import {
  INTEGRATIONS,
  SHARED,
  TOOLS,
  type Integration,
  type Results,
} from "../site/tools.ts";
import { imagesIn } from "./renovate.ts";

const LABEL = "integration:";

/** One job: the integration, the test files to run, what to install first, and at which versions. */
export type Job = {
  id: string;
  name: string;
  files: string;
  setup: string[];
  versions: Record<string, string>;
};

/** The images its documented configuration names: for a CI tool, what was tested. */
const images = (id: string): [string, string][] => {
  const snippet = TOOLS.find((tool) => tool.id === id)?.snippet;
  return snippet
    ? imagesIn(readSnippet(snippet).code).map((image) => ["image", image])
    : [];
};

const job = ({ id, name, check }: Integration): Job => ({
  id,
  name,
  files: check.evidence.join(" "),
  setup: check.setup ?? [],
  versions: Object.fromEntries([
    ...(check.pins ?? []).map(({ name: pin, version }): [string, string] => [pin, version]),
    ...images(id),
  ]),
});

/** The jobs for a run: the labelled integrations, or every one (and the shared claims) if none is. */
export const e2eMatrix = (labels: readonly string[] = []): { include: Job[] } => {
  const wanted = labels
    .filter((label) => label.startsWith(LABEL))
    .map((label) => label.slice(LABEL.length));
  const all = [...INTEGRATIONS, SHARED];
  const unknown = wanted.filter((id) => !all.some((item) => item.id === id));
  if (unknown.length)
    throw new Error(`No integration ${unknown.join(", ")} in site/tools.ts`);
  const chosen = wanted.length
    ? all.filter(({ id }) => wanted.includes(id))
    : all;
  return { include: chosen.map(job) };
};

/** A job of the GitHub API's list for a run, as much of it as is read. */
export type ApiJob = {
  name: string;
  conclusion: string | null;
  html_url: string;
  completed_at: string | null;
};

/** The workflow names each job `<name> [<id>]`; this reads the id back. */
const idOf = (name: string): string | undefined =>
  /\[([\w-]+)\]$/.exec(name)?.at(1);

/** What each integration's job did in this run. */
export const e2eResults = (
  jobs: readonly ApiJob[],
  run: string,
  matrix: { include: Job[] },
): Results => ({
  run,
  integrations: Object.fromEntries(
    matrix.include.flatMap(({ id, versions }) => {
      const found = jobs.find(({ name }) => idOf(name) === id);
      return found
        ? [
            [
              id,
              {
                status: found.conclusion ?? "unfinished",
                url: found.html_url,
                finishedAt: found.completed_at ?? "",
                versions,
              },
            ],
          ]
        : [];
    }),
  ),
});

const main = (): void => {
  const [, , command, file] = process.argv;
  // The pull request's labels; `null` outside pull requests.
  const labels = (JSON.parse(process.env.LABELS || "null") as string[] | null) ?? [];
  const matrix = e2eMatrix(labels);
  if (command === "matrix") {
    console.info(`matrix=${JSON.stringify(matrix)}`);
    return;
  }
  if (command === "report" && file) {
    const { jobs } = JSON.parse(fs.readFileSync(file, "utf8")) as { jobs: ApiJob[] };
    console.info(JSON.stringify(e2eResults(jobs, process.env.RUN_URL ?? "", matrix), null, 2));
    return;
  }
  throw new Error("usage: node scripts/e2e.ts matrix | report <jobs.json>");
};

// Run as a script, not imported by a test.
const [, script] = process.argv;
if (script && import.meta.url === pathToFileURL(script).href) main();
