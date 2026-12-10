#!/usr/bin/env node
// The check runs on every commit, so it is the only code loaded up front. The
// other commands are modules, each imported when its flag is given.
import process from "node:process";
import { findJavaScript, findUnusedIgnoreLines } from "./ts-only.ts";
import { report } from "./report.ts";

type Command = { run: (args: string[]) => void | Promise<void> };

/** Each command's flag, its module, and the options it takes besides paths. */
const COMMANDS: Record<string, { load: () => Promise<Command>; options: string[] }> = {
  "--init": { load: () => import("./init.ts"), options: [] },
  "--install-skill": {
    load: () => import("./skill.ts"),
    options: ["--global", "--dir", "--force"],
  },
  "--migrate": { load: () => import("./migrate.ts"), options: [] },
};

/** Options whose next argument is their value, not a path. */
const TAKES_VALUE = ["--dir"];

const HELP = `Usage: ts-only [paths...]

Fails if git tracks a JavaScript file, outside what a .tsonlyignore lists.

  ts-only [paths...]        Check the repository, or only these folders and files
  ts-only --init            Write a .tsonlyignore listing today's JavaScript, so only new files fail
  ts-only --migrate [paths...]
                            Rename the JavaScript files to TypeScript, in place, staged as renames
  ts-only --install-skill   Install the agent skill in .claude/skills
      --global              In ~/.claude/skills, for every project
      --dir <folder>        In <folder>/ts-only
      --force               Replace a newer or edited copy
  ts-only --version         Print the version
  ts-only --help            Print this help

Docs: https://marcllobet.github.io/ts-only/reference/cli`;

const check = (paths: string[]): void => {
  const { ok, lines } = report(
    findJavaScript(paths),
    findUnusedIgnoreLines(paths),
  );
  lines.forEach((line) => (ok ? console.info(line) : console.error(line)));
  if (!ok) process.exitCode = 1;
};

/** The flags given: what starts with `-`, except the value of an option that takes one. */
const flagsIn = (args: string[]): string[] =>
  args.filter(
    (arg, index) =>
      arg.startsWith("-") && !TAKES_VALUE.includes(args[index - 1] ?? ""),
  );

/** The command's flag, if one is given, after checking that every flag fits it. */
const commandIn = (args: string[]): string | undefined => {
  const flags = flagsIn(args);
  const commands = flags.filter((flag) => Object.hasOwn(COMMANDS, flag));
  if (commands.length > 1)
    throw new Error(`${commands.join(" and ")} are separate commands: give one`);
  const [command] = commands;
  const allowed = command ? [command, ...(COMMANDS[command]?.options ?? [])] : [];
  const unknown = flags.find((flag) => !allowed.includes(flag));
  if (unknown)
    throw new Error(
      `${unknown} is not an option${command ? ` of ${command}` : ""}. See ts-only --help`,
    );
  return command;
};

const main = async (args: string[]): Promise<void> => {
  // Asking for help or the version never runs anything else.
  if (args.includes("--help") || args.includes("-h")) {
    console.info(HELP);
    return;
  }
  if (args.includes("--version")) {
    const { packageVersion } = await import("./skill.ts");
    console.info(packageVersion());
    return;
  }
  const command = commandIn(args);
  const entry = command ? COMMANDS[command] : undefined;
  if (!entry) {
    check(args);
    return;
  }
  const rest = args.filter((arg) => arg !== command);
  await (await entry.load()).run(rest);
};

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(`ts-only: ${(error as Error).message}`);
  process.exitCode = 2;
}
