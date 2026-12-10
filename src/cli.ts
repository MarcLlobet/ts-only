#!/usr/bin/env node
// The check is what runs on every commit, so it is the only code loaded up
// front. Every other command is a module imported when it is asked for.
import process from "node:process";
import { requireGit, type GitOperation } from "./git.ts";
import {
  findJavaScript,
  findUnusedIgnoreLines,
  GIT_NEEDS as CHECK_GIT_NEEDS,
} from "./ts-only.ts";
import { report } from "./report.ts";

/** A command module: what it runs, and the git commands it needs for that (see src/git.ts). */
type Command = {
  run: (args: string[]) => void | Promise<void>;
  GIT_NEEDS: readonly GitOperation[];
};

const COMMANDS: Record<string, () => Promise<Command>> = {
  ignore: () => import("./ignore.ts"),
  skill: () => import("./skill.ts"),
  migrate: () => import("./migrate.ts"),
};

const HELP = `Usage: ts-only <command> [options]

Commands:
  ts-only [check] [paths...]   Fail if git tracks JavaScript files (the default)
  ts-only ignore               Write a .tsonlyignore listing today's JavaScript, so only new files fail
  ts-only migrate [paths...]   Rename the JavaScript files to TypeScript on a new branch, in its own folder
      --branch <name>          Branch to create (default: <current branch>-ts-only)
      --dir <folder>           Folder to check it out in (default: next to the repository)
  ts-only skill                Install the agent skill in .claude/skills
      --global                 In ~/.claude/skills, for every project
      --dir <folder>           In <folder>/ts-only
      --force                  Replace a newer or edited copy
  ts-only help                 Show this help

To check a folder whose name is a command, write it as a path: ts-only ./migrate
Docs: https://marcllobet.github.io/ts-only/reference/cli`;

const check = (paths: string[]): void => {
  const { ok, lines } = report(
    findJavaScript(paths),
    findUnusedIgnoreLines(paths),
  );
  lines.forEach((line) => (ok ? console.info(line) : console.error(line)));
  if (!ok) process.exitCode = 1;
};

/** v2's flags, with the command that replaced each. Remove in v4. */
const RENAMED: Record<string, string> = {
  "--init": "ignore",
  "--install-skill": "skill",
};

/** The command and its arguments, with the old flags turned into commands. */
const parse = (argv: string[]): [string, string[]] => {
  const old = argv.find((arg) => Object.hasOwn(RENAMED, arg));
  if (old) {
    const command = RENAMED[old] ?? "";
    console.warn(
      `ts-only: ${old} is now \`ts-only ${command}\`. The flag still works, but will be removed in a future version.`,
    );
    return [command, argv.filter((arg) => arg !== old)];
  }
  const [first = "", ...rest] = argv;
  if (["help", "--help", "-h"].includes(first)) return ["help", rest];
  if (first === "check" || Object.hasOwn(COMMANDS, first)) return [first, rest];
  return ["check", argv];
};

const [command, args] = parse(process.argv.slice(2));

try {
  const load = COMMANDS[command];
  if (command === "help") console.info(HELP);
  else if (load) {
    const module = await load();
    // Before it starts: a git too old fails here, naming the git it needs.
    requireGit(`ts-only ${command}`, module.GIT_NEEDS);
    await module.run(args);
  } else {
    requireGit("ts-only", CHECK_GIT_NEEDS);
    check(args);
  }
} catch (error) {
  console.error(`ts-only: ${(error as Error).message}`);
  process.exitCode = 2;
}
