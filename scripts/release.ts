import { execFileSync } from "node:child_process";
import fs from "node:fs";
import process from "node:process";

type Bump = "major" | "minor" | "patch";
/** `skip` changes never release by themselves; they are listed in the notes of the next release. */
type Kind = Bump | "skip";
type Change = { bump: Kind; line: string };

const BUMPS: Bump[] = ["major", "minor", "patch"];
const SECTIONS: Kind[] = [...BUMPS, "skip"];
const HEADINGS: Record<Kind, string> = {
  major: "Breaking changes",
  minor: "Features",
  patch: "Fixes",
  skip: "Other changes",
};

/** A commit's message: for a merged pull request, its title and number. */
const messageOf = (subject: string, body: string): string => {
  const [, mergedPr] = subject.match(/^Merge pull request #(\d+)/) ?? [];
  const [firstLine] = body.trim().split("\n");
  return mergedPr ? `${firstLine} (#${mergedPr})` : subject;
};

/** A sentence in the changelog, however the pull request's title began. */
const sentence = (title: string): string => {
  const [first = "", ...rest] = title;
  return first.toUpperCase() + rest.join("");
};

const linkTo = (repo: string, sha: string, pr?: string): string =>
  pr
    ? `[#${pr}](https://github.com/${repo}/pull/${pr})`
    : `[${sha.slice(0, 7)}](https://github.com/${repo}/commit/${sha})`;

export const parseLog = (log: string, repo: string): Change[] =>
  log.split("\x1e").flatMap((entry) => {
    const [sha = "", subject = "", body = ""] = entry.trim().split("\x1f");
    const match = messageOf(subject, body).match(
      /^(patch|minor|major|skip):\s*(.+?)(?:\s*\(#(\d+)\))?$/i,
    );
    if (!match) return [];
    const [, bump = "", title = "", pr] = match;
    return [
      {
        bump: bump.toLowerCase() as Kind,
        line: `- ${sentence(title)} (${linkTo(repo, sha, pr)})`,
      },
    ];
  });

/**
 * The changes a release lists: every commit on the main line (what was merged
 * or pushed there), and every pull request merged anywhere in between, such as
 * one merged into another pull request's branch before that one reached main.
 * `log` is `git log` of the release's range without --first-parent, and
 * `mainLine` the commits --first-parent would list.
 */
export const releasedChanges = (
  log: string,
  mainLine: ReadonlySet<string>,
  repo: string,
): Change[] => {
  const entries = log.split("\x1e").filter((entry) => {
    const [sha = "", subject = ""] = entry.trim().split("\x1f");
    return mainLine.has(sha) || /^Merge pull request #\d+/.test(subject);
  });
  const changes = parseLog(entries.join("\x1e"), repo);
  return changes.filter(
    (change, index) =>
      changes.findIndex((other) => other.line === change.line) === index,
  );
};

export const releaseNotes = (changes: Change[]): string =>
  SECTIONS.map((bump) => ({
    bump,
    lines: changes.filter((change) => change.bump === bump).map((c) => c.line),
  }))
    .filter(({ lines }) => lines.length)
    .map(({ bump, lines }) =>
      [`### ${HEADINGS[bump]}`, "", ...lines, ""].join("\n"),
    )
    .join("\n");

export const addToChangelog = (
  changelog: string,
  heading: string,
  notes: string,
): string => {
  const previous = changelog.replace(/^# Changelog\n+/, "");
  return [
    "# Changelog",
    "",
    heading,
    "",
    notes + (previous ? "\n" + previous : ""),
  ].join("\n");
};

const sh = (command: string, ...args: string[]): string =>
  execFileSync(command, args, { encoding: "utf8" }).trim();

const lastTag = (): string =>
  sh("git", "describe", "--tags", "--abbrev=0", "--match", "v*.*.*");

const pendingChanges = (tag: string): Change[] => {
  const range = `${tag}..HEAD`;
  return releasedChanges(
    sh("git", "log", "--reverse", "--format=%H%x1f%s%x1f%b%x1e", range),
    new Set(sh("git", "rev-list", "--first-parent", range).split("\n")),
    process.env.GITHUB_REPOSITORY ?? "MarcLlobet/ts-only",
  );
};

const publish = (bump: Bump, changes: Change[]): string => {
  const version = sh("npm", "version", bump, "--no-git-tag-version");
  const notes = releaseNotes(changes);
  const changelog = fs.existsSync("CHANGELOG.md")
    ? fs.readFileSync("CHANGELOG.md", "utf8")
    : "";
  const date = new Date().toISOString().slice(0, 10);
  fs.writeFileSync("release-notes.md", notes);
  fs.writeFileSync(
    "CHANGELOG.md",
    addToChangelog(changelog, `## ${version} (${date})`, notes),
  );
  const [major] = version.split(".");
  return ["release=true", `tag=${version}`, `major=${major}`].join("\n");
};

const plan = (): string => {
  const changes = pendingChanges(lastTag());
  const bump = BUMPS.find((b) => changes.some((change) => change.bump === b));
  return bump ? publish(bump, changes) : "release=false";
};

const [, entry = ""] = process.argv;

if (entry.endsWith("release.ts")) {
  const output = plan();
  console.log(output);
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, output + "\n");
  }
}
