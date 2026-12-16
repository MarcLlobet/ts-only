// The E2E workflow's two ends, built from the integrations in site/tools.ts:
//
//   node scripts/e2e.ts matrix            the jobs to run, as a GitHub Actions matrix
//   node scripts/e2e.ts report jobs.json  what they did, as e2e-results.json
//
// A pull request runs only the integrations that its changes can break
// (scripts/e2e-scope.ts) and those of its `integration:<id>` labels (Renovate's,
// when that tool has a new release). On main, and by hand, they all run.
// The report is what the website shows next to each integration.
import { execFileSync } from "node:child_process";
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
import { scope } from "./e2e-scope.ts";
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

/**
 * The jobs for a run: what a pull request's labels and changed files call for,
 * or every integration (and the shared claims) when there is no pull request.
 */
export const e2eMatrix = (
  labels: readonly string[] = [],
  files?: readonly string[],
): { include: Job[] } => {
  const all = [...INTEGRATIONS, SHARED];
  const labelled = labels
    .filter((label) => label.startsWith(LABEL))
    .map((label) => label.slice(LABEL.length));
  const unknown = labelled.filter((id) => !all.some((item) => item.id === id));
  if (unknown.length)
    throw new Error(`No integration ${unknown.join(", ")} in site/tools.ts`);
  if (!files) return { include: all.map(job) };
  const wanted = scope(labelled, files);
  return { include: all.filter(({ id }) => wanted.includes(id)).map(job) };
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

/** What a pull request changes. GitHub checks it out merged, so its base is the first parent. */
const changedFiles = (): string[] =>
  execFileSync("git", ["diff", "--name-only", "--no-renames", "HEAD^1", "HEAD"], {
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean);

const main = (): void => {
  const [, , command, file] = process.argv;
  if (command === "matrix") {
    // The pull request's labels; `null` outside pull requests.
    const labels = JSON.parse(process.env.LABELS || "null") as string[] | null;
    const matrix = labels ? e2eMatrix(labels, changedFiles()) : e2eMatrix();
    console.info(`matrix=${JSON.stringify(matrix)}
jobs=${matrix.include.length}`);
    return;
  }
  if (command === "report" && file) {
    const { jobs } = JSON.parse(fs.readFileSync(file, "utf8")) as { jobs: ApiJob[] };
    console.info(JSON.stringify(e2eResults(jobs, process.env.RUN_URL ?? "", e2eMatrix()), null, 2));
    return;
  }
  throw new Error("usage: node scripts/e2e.ts matrix | report <jobs.json>");
};

// Run as a script, not imported by a test.
const [, script] = process.argv;
if (script && import.meta.url === pathToFileURL(script).href) main();
