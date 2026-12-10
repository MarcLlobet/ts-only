#!/usr/bin/env node
// The check is what runs on every commit, so it is the only code loaded up
// front. Every other command is imported when it is asked for.
import process from "node:process";
import {
  countLabel,
  findJavaScript,
  findUnusedIgnoreLines,
} from "./ts-only.ts";
import { report } from "./report.ts";

const ignoreCommand = async (): Promise<void> => {
  const { ignore } = await import("./ignore.ts");
  const files = ignore();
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

const skillCommand = async (args: string[]): Promise<void> => {
  const { installMessage, installSkill, packageVersion, skillsDir } =
    await import("./skill.ts");
  const dir = option(args, "--dir") ?? skillsDir(args.includes("--global"));
  const version = packageVersion();
  const result = installSkill(dir, {
    force: args.includes("--force"),
    version,
  });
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
};

/** Old names that still work, with the one to use instead. Remove in v3. */
const RENAMED: Record<string, string> = {
  "--init": "--ignore",
  "--install-skill": "--skill",
};

const args = process.argv.slice(2).map((arg) => {
  const renamed = RENAMED[arg];
  if (!renamed) return arg;
  console.warn(`ts-only: ${arg} is now ${renamed}, and the old name will be removed in v3.`);
  return renamed;
});

try {
  if (args.includes("--skill")) await skillCommand(args);
  else if (args.includes("--ignore")) await ignoreCommand();
  else checkCommand(args);
} catch (error) {
  console.error(`ts-only: ${(error as Error).message}`);
  process.exitCode = 2;
}
