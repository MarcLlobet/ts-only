#!/usr/bin/env node
// The check runs on every commit, so it is the only code loaded up front. The
// other commands are modules, each imported when its flag is given.
import process from "node:process";
import { check, HintedError } from "./ts-only.ts";
import { headerLine, report } from "./report.ts";
import { currentFolder, inGitHook, painter } from "./terminal.ts";
import { packageVersion } from "./version.ts";

type Command = { run: (args: string[]) => void | Promise<void> };

/** Each command's flag, its module, and the options it takes besides paths. */
const COMMANDS: Record<string, { load: () => Promise<Command>; options: string[] }> = {
  "--init": { load: () => import("./init.ts"), options: [] },
  "--install-skill": {
    load: () => import("./skill.ts"),
    options: ["--global", "--dir", "--force"],
  },
};

/** Options whose next argument is their value, not a path. */
const TAKES_VALUE = ["--dir"];

const HELP = `Usage: ts-only [paths...]

Fails if git tracks a JavaScript file, outside what a .tsonlyignore lists.

  ts-only [paths...]        Check the repository, or only these folders and files
  ts-only --init            Write a .tsonlyignore listing today's JavaScript, so only new files fail
  ts-only --install-skill   Install the agent skill in .claude/skills
      --global              In ~/.claude/skills, for every project
      --dir <folder>        In <folder>/ts-only
      --force               Replace a newer or edited copy
  ts-only --version         Print the version
  ts-only --help            Print this help

Docs: https://marcllobet.github.io/ts-only/reference/cli`;

const header = (): { version: string; folder: string } => ({
  version: packageVersion(),
  folder: currentFolder(),
});

const runCheck = (paths: string[]): void => {
  const result = check(paths);
  const failed = result.files.length + result.unused.length > 0;
  const stream = failed ? process.stderr : process.stdout;
  const { lines } = report(result, {
    paint: painter(stream),
    ...(stream.isTTY && {
      header: header(),
      milliseconds: Math.round(performance.now()),
      full: !inGitHook(),
    }),
  });
  lines.forEach((line) => (failed ? console.error(line) : console.info(line)));
  if (failed) process.exitCode = 1;
};

/** In a terminal, under the same header as the check. Elsewhere, `ts-only: ` and the reason. */
const printError = (error: Error): void => {
  const { stderr } = process;
  const paint = painter(stderr);
  const { message } = error;
  const hint = error instanceof HintedError ? error.hint : undefined;
  const lines = stderr.isTTY
    ? [
        "",
        headerLine(header(), paint),
        "",
        `${paint("fail", "ERROR")} ${paint("red", `${message.charAt(0).toUpperCase()}${message.slice(1)}`)}`,
        ...(hint ? ["", `  ${hint}`] : []),
      ]
    : [`ts-only: ${message}`, ...(hint ? [hint] : [])];
  lines.forEach((line) => console.error(line));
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
    console.info(packageVersion());
    return;
  }
  const command = commandIn(args);
  const entry = command ? COMMANDS[command] : undefined;
  if (!entry) {
    runCheck(args);
    return;
  }
  const rest = args.filter((arg) => arg !== command);
  await (await entry.load()).run(rest);
};

try {
  await main(process.argv.slice(2));
} catch (error) {
  printError(error as Error);
  process.exitCode = 2;
}
