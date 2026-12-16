// The E2E workflow's two ends, built from the integrations in site/tools.ts:
//
//   node scripts/e2e.ts matrix            the jobs to run, as a GitHub Actions matrix
//   node scripts/e2e.ts report jobs.json  what they did, as e2e-results.json
//
// A pull request runs the integrations whose files it changes: e2e/<id>/ and
// docs/snippets/<id>/. On main, before a release, and by hand, they all run.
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
import { versionsIn } from "../e2e/lib/versions.ts";

/** One job: the integration, and the versions it tests. */
export type Job = {
  id: string;
  name: string;
  versions: Record<string, string>;
};

/** The Docker images a snippet names: `image: node:24` (YAML) or `image 'node:24'` (a Jenkinsfile). */
export const imagesIn = (code: string): string[] =>
  [...code.matchAll(/\bimage:?\s+["']?([\w./-]+:[\w.-]+)/g)].map(
    ([, image = ""]) => image,
  );

/** The images its documented configuration names: for a CI tool, what was tested. */
const images = (id: string): [string, string][] => {
  const snippet = TOOLS.find((tool) => tool.id === id)?.snippet;
  return snippet
    ? imagesIn(readSnippet(snippet).code).map((image) => ["image", image])
    : [];
};

const job = ({ id, name }: Integration): Job => ({
  id,
  name,
  versions: Object.fromEntries([
    ...versionsIn(id).map(({ name: tool, version }) => [tool, version]),
    ...images(id),
  ]) as Job["versions"],
});

/** What every test uses. Changing it runs them all. */
const COMMON =
  /^(e2e\/(lib\/|run\.sh$)|scripts\/e2e\.ts$|\.github\/(workflows\/e2e\.yml$|actions\/setup\/))/;

/** Whether a file is of an integration: the folder says it. `husky-bun` is Husky's too. */
const isOf = (id: string, file: string): boolean => {
  const folder = /^(?:e2e|docs\/snippets)\/([^/]+)\//.exec(file)?.at(1);
  return folder === id || Boolean(folder?.startsWith(`${id}-`));
};

/** The jobs for a run: those of the files a pull request changes, or all of them without a list. */
export const e2eMatrix = (files?: readonly string[]): { include: Job[] } => {
  const all = [...INTEGRATIONS, SHARED];
  const chosen =
    !files || files.some((file) => COMMON.test(file))
      ? all
      : all.filter(({ id }) => files.some((file) => isOf(id, file)));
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
    const isPullRequest = process.env.GITHUB_EVENT_NAME === "pull_request";
    const matrix = e2eMatrix(isPullRequest ? changedFiles() : undefined);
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
