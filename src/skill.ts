// Installs the agent skill that ships in the package. The folder is always
// called `ts-only`, so there is only ever one copy; the version of ts-only that
// installed it is written into its frontmatter, which is how an old copy is
// told apart from a new one.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { option } from "./args.ts";
import type { GitOperation } from "./git.ts";

/** `skill` copies files and runs no git command (see src/git.ts). */
export const GIT_NEEDS = [] as const satisfies readonly GitOperation[];

export const SKILL_NAME = "ts-only";
const SKILL_FILE = "SKILL.md";

/** Where Claude Code looks for skills: the project's, or the user's for every project. */
export const skillsDir = (global = false): string =>
  global
    ? path.join(os.homedir(), ".claude", "skills")
    : path.join(".claude", "skills");

// The same paths work from src/ (tests, the repository) and dist/ (the package).
const packaged = fileURLToPath(
  new URL(`../skills/${SKILL_NAME}`, import.meta.url),
);

export const packageVersion = (): string =>
  (
    JSON.parse(
      fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as { version: string }
  ).version;

/** The skill with `metadata.version` added to its frontmatter. */
export const stamp = (skill: string, version: string): string => {
  // A Windows checkout has CRLF line endings: stamp it as LF, then give them back.
  const crlf = skill.includes("\r\n");
  const text = skill.replace(/\r\n/g, "\n");
  const end = text.indexOf("\n---", 4);
  if (!text.startsWith("---\n") || end < 0)
    throw new Error(`the packaged ${SKILL_FILE} has no frontmatter`);
  const stamped = `${text.slice(0, end)}
metadata:
  version: ${version}${text.slice(end)}`;
  return crlf ? stamped.replace(/\n/g, "\r\n") : stamped;
};

/** The `metadata.version` of an installed skill, if it has one. */
export const stampedVersion = (skill: string): string | undefined => {
  const [, header = ""] = /^---\r?\n([\s\S]*?)\r?\n---/.exec(skill) ?? [];
  const [, version] =
    /^metadata:[ \t]*\r?\n(?:[ \t]+.*\r?\n)*?[ \t]+version:[ \t]*["']?([^"'\s]+)/m.exec(
      [header, ""].join("\n"),
    ) ?? [];
  return version;
};

/** Compares two versions like 2.10.0 and 2.9.1 by their numbers. */
export const compareVersions = (a: string, b: string): number => {
  const parts = (version: string): number[] => {
    const [core = ""] = version.split(/[-+]/);
    return core.split(".").map((part) => Number(part) || 0);
  };
  const [left, right] = [parts(a), parts(b)];
  const index = [0, 1, 2].find((i) => (left[i] ?? 0) !== (right[i] ?? 0));
  return index === undefined ? 0 : (left[index] ?? 0) - (right[index] ?? 0);
};

export type Installed =
  | { status: "installed"; to: string }
  | { status: "updated"; from: string; to: string }
  | { status: "current"; to: string }
  | { status: "newer"; from: string; to: string }
  | { status: "unversioned"; to: string }
  | { status: "replaced"; from?: string; to: string };

const installedFile = (dir: string): string =>
  path.join(dir, SKILL_NAME, SKILL_FILE);

const readInstalled = (dir: string): string | undefined => {
  const file = installedFile(dir);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : undefined;
};

const classify = (existing: string | undefined, to: string): Installed => {
  if (existing === undefined) return { status: "installed", to };
  const from = stampedVersion(existing);
  if (from === undefined) return { status: "unversioned", to };
  const order = compareVersions(from, to);
  if (order < 0) return { status: "updated", from, to };
  if (order > 0) return { status: "newer", from, to };
  return { status: "current", to };
};

const copySkill = (dir: string, version: string): void => {
  const target = path.join(dir, SKILL_NAME);
  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(packaged, target, { recursive: true });
  fs.writeFileSync(
    installedFile(dir),
    stamp(fs.readFileSync(path.join(packaged, SKILL_FILE), "utf8"), version),
  );
};

/**
 * Copies the skill to `<dir>/ts-only`. An older copy is replaced; a copy that
 * is newer, or has no version (written or edited by hand), is left alone
 * unless `force` is set.
 */

type InstallSkillOptions = {
  force?: boolean;
  version: string;
};
export const installSkill = (
  dir: string,
  options: InstallSkillOptions,
): Installed => {
  const { force, version } = options ?? {};
  const outcome = classify(readInstalled(dir), version);
  if (outcome.status === "installed" || outcome.status === "updated") {
    copySkill(dir, version);
    return outcome;
  }
  if (
    force &&
    (outcome.status === "newer" || outcome.status === "unversioned")
  ) {
    copySkill(dir, version);
    return {
      status: "replaced",
      to: version,
      ...(outcome.status === "newer" && { from: outcome.from }),
    };
  }
  return outcome;
};

/** What `ts-only skill` prints for each outcome. */
export const installMessage = (result: Installed, dir: string): string => {
  const where = path.join(dir, SKILL_NAME);
  switch (result.status) {
    case "installed":
      return `Installed the ts-only skill ${result.to} in ${where}.`;
    case "updated":
      return `Updated the ts-only skill in ${where}: ${result.from} → ${result.to}.`;
    case "current":
      return `The ts-only skill in ${where} is already up to date (${result.to}).`;
    case "newer":
      return `The ts-only skill in ${where} is ${result.from}, newer than this ts-only (${result.to}). Left it as it is; run a newer ts-only, or add --force to replace it.`;
    case "unversioned":
      return `${where} has a ${SKILL_FILE} that ts-only didn't install (it has no version). Left it as it is; add --force to replace it.`;
    case "replaced":
      return `Replaced the ts-only skill in ${where}${result.from ? ` (was ${result.from})` : ""} with ${result.to}.`;
  }
};

/** `ts-only skill [--global | --dir <folder>] [--force]` */
export const run = (args: string[]): void => {
  const dir =
    option(args, "--dir", ".claude/skills") ??
    skillsDir(args.includes("--global"));
  const result = installSkill(dir, {
    force: args.includes("--force"),
    version: packageVersion(),
  });
  const message = installMessage(result, dir);
  if (result.status === "newer" || result.status === "unversioned")
    console.warn(message);
  else console.info(message);
};
