// How the terminal affects the output: colours, and how much to say.
import os from "node:os";
import path from "node:path";
import process from "node:process";
import type { Paint, Style } from "./report.ts";

// The terminal's own 16 colours, so they follow the user's theme. `util.styleText`
// would do, but Node.js 18 doesn't have it.
const CODES: Record<Style, string> = {
  red: "31",
  green: "32",
  yellow: "33",
  cyan: "36",
  dim: "2",
  name: "30;46",
  pass: "30;42",
  fail: "30;41",
};

const isLabel = (style: Style): boolean =>
  ["name", "pass", "fail"].includes(style);

const ESCAPE = "\u001b[";

const colored: Paint = (style, text) =>
  `${ESCAPE}${CODES[style]}m${isLabel(style) ? ` ${text} ` : text}${ESCAPE}0m`;

const plain: Paint = (_, text) => text;

type Stream = Pick<NodeJS.WriteStream, "isTTY" | "hasColors">;

/** FORCE_COLOR wins, as in Node.js. Otherwise only a terminal that has colours and no NO_COLOR gets them. */
const wantsColor = (stream: Stream, env: NodeJS.ProcessEnv): boolean => {
  const { FORCE_COLOR, NO_COLOR } = env;
  if (FORCE_COLOR !== undefined) return !["0", "false"].includes(FORCE_COLOR);
  return Boolean(!NO_COLOR && stream.isTTY && stream.hasColors());
};

export const painter = (
  stream: Stream,
  env: NodeJS.ProcessEnv = process.env,
): Paint => (wantsColor(stream, env) ? colored : plain);

/** Git runs a hook on every commit, so there a passing check says one line. It sets these for its hooks. */
export const inGitHook = (env: NodeJS.ProcessEnv = process.env): boolean =>
  Boolean(env.GIT_INDEX_FILE ?? env.GIT_EXEC_PATH);

/** The current folder, with the home folder as `~`. */
export const currentFolder = (): string => {
  const [cwd, home] = [process.cwd(), os.homedir()];
  if (cwd === home) return "~";
  return cwd.startsWith(home + path.sep) ? `~${cwd.slice(home.length)}` : cwd;
};
