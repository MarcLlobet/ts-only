#!/usr/bin/env node
import process from "node:process";
import {
  countLabel,
  findJavaScript,
  findUnusedIgnoreLines,
  init,
} from "./ts-only.ts";
import { report } from "./report.ts";
import {
  installMessage,
  installSkill,
  packageVersion,
  skillsDir,
  staleSkillWarning,
} from "./skill.ts";

const initCommand = (): void => {
  const files = init();
  console.info(
    `Created .tsonlyignore with ${countLabel(files.length)}. New JavaScript files will fail from now on.`,
  );
};

/** The value after `flag`, as in `--dir .agents/skills`. */
const option = (args: string[], flag: string): string | undefined => {
  const index = args.indexOf(flag);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith("--"))
    throw new Error(`${flag} needs a folder, as in ${flag} .claude/skills`);
  return value;
};

const installSkillCommand = (args: string[]): void => {
  const dir = option(args, "--dir") ?? skillsDir(args.includes("--global"));
  const version = packageVersion();
  const result = installSkill(dir, { force: args.includes("--force"), version });
  const message = installMessage(result, dir);
  if (result.status === "newer" || result.status === "unversioned")
    console.warn(message);
  else console.info(message);
};

const checkCommand = (paths: string[]): void => {
  const { ok, lines } = report(
    findJavaScript(paths),
    findUnusedIgnoreLines(paths),
  );
  lines.forEach((line) => (ok ? console.info(line) : console.error(line)));
  if (!ok) process.exitCode = 1;
  const stale = staleSkillWarning();
  if (stale) console.warn(stale);
};

const args = process.argv.slice(2);

try {
  if (args.includes("--install-skill")) installSkillCommand(args);
  else if (args.includes("--init")) initCommand();
  else checkCommand(args);
} catch (error) {
  console.error(`ts-only: ${(error as Error).message}`);
  process.exitCode = 2;
}
