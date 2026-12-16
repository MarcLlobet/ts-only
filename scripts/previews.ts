// The previews of the website that open pull requests have:
//
//   node scripts/previews.ts add      puts each one in _site/pr/<number>/
//   node scripts/previews.ts comment  writes its link on each pull request
//
// docs-preview.yml builds them, and leaves them as the artifact `site-preview`.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { SITE } from "../site/llms-build.ts";

const ARTIFACT = "site-preview";

/** A pull request of the GitHub API, as much of it as is read. */
export type Pull = {
  number: number;
  head: { ref: string; repo: { id: number } | null };
  base: { repo: { id: number } };
};

/** An artifact of the GitHub API, as much of it as is read. */
export type Artifact = {
  expired: boolean;
  created_at: string;
  workflow_run: {
    id: number;
    head_branch: string;
    head_sha: string;
    head_repository_id: number;
  } | null;
};

export type Preview = { number: number; sha: string; run: number };

/** The newest preview of each pull request. Those from a fork have none: they could publish anything. */
export const previews = (
  pulls: readonly Pull[],
  artifacts: readonly Artifact[],
): Preview[] =>
  pulls.flatMap(({ number, head, base }) => {
    const { repo, ref } = head;
    if (repo?.id !== base.repo.id) return [];
    const [newest] = artifacts
      .filter(
        ({ expired, workflow_run: run }) =>
          !expired &&
          run?.head_branch === ref &&
          run.head_repository_id === repo.id,
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return newest?.workflow_run
      ? [
          {
            number,
            sha: newest.workflow_run.head_sha,
            run: newest.workflow_run.id,
          },
        ]
      : [];
  });

/** Search engines should only list the real website. */
export const hideFromSearch = (html: string): string =>
  html.replace("<head>", '<head><meta name="robots" content="noindex" />');

const gh = (...args: string[]): string =>
  execFileSync("gh", args, { encoding: "utf8", maxBuffer: 1 << 28 });

const repository = process.env.GITHUB_REPOSITORY ?? "MarcLlobet/ts-only";

const open = (): Preview[] => {
  const pulls = JSON.parse(
    gh("api", `repos/${repository}/pulls?state=open&per_page=100`),
  ) as Pull[];
  const { artifacts } = JSON.parse(
    gh("api", `repos/${repository}/actions/artifacts?name=${ARTIFACT}&per_page=100`),
  ) as { artifacts: Artifact[] };
  return previews(pulls, artifacts);
};

const add = ({ number, run }: Preview): void => {
  const dir = `_site/pr/${number}`;
  gh("run", "download", String(run), "--repo", repository, "--name", ARTIFACT, "--dir", dir);
  fs.readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".html"))
    .map((file) => path.join(dir, file))
    .forEach((file) =>
      fs.writeFileSync(file, hideFromSearch(fs.readFileSync(file, "utf8"))),
    );
  console.info(`Added the preview of #${number}`);
};

/** Marks the comment as ours, to update it instead of writing another. Not shown on GitHub. */
const MARK = "<!-- ts-only docs preview -->";

/** The comment a pull request gets, with the commit its preview was built from. */
export const commentBody = ({ number, sha }: Preview): string =>
  `${MARK}
**Docs preview:** ${SITE}/pr/${number}/

Built from ${sha.slice(0, 7)}. This comment is updated on each new preview.`;

/** A comment of the GitHub API, as much of it as is read. */
export type Comment = { id: number; body: string; user: { login: string } | null };

/** Our comment among a pull request's, if it has one. Anybody can write the mark, so the author counts too. */
export const ownComment = (comments: readonly Comment[]): Comment | undefined =>
  comments.find(
    ({ body, user }) =>
      user?.login === "github-actions[bot]" && body.startsWith(MARK),
  );

const comment = (preview: Preview): void => {
  const issues = `repos/${repository}/issues`;
  const comments = JSON.parse(
    gh("api", "--paginate", `${issues}/${preview.number}/comments?per_page=100`),
  ) as Comment[];
  const body = commentBody(preview);
  const own = ownComment(comments);
  if (own?.body === body) return;
  const target = own
    ? ["--method", "PATCH", `${issues}/comments/${own.id}`]
    : [`${issues}/${preview.number}/comments`];
  gh("api", ...target, "-f", `body=${body}`);
  console.info(`Commented on #${preview.number}`);
};

const COMMANDS: Record<string, (preview: Preview) => void> = { add, comment };

const main = (): void => {
  const [, , command = ""] = process.argv;
  const run = COMMANDS[command];
  if (!run) throw new Error("usage: node scripts/previews.ts add | comment");
  open().forEach(run);
};

// Run as a script, not imported by a test.
const [, script] = process.argv;
if (script && import.meta.url === pathToFileURL(script).href) main();
