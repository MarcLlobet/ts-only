import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { isJavaScript } from "./report.ts";

export { annotation, countLabel, suggestion } from "./report.ts";

const gitError = (error: unknown, targets: string[]): Error => {
  const { code, stderr, message } = error as NodeJS.ErrnoException & {
    stderr?: Buffer | string;
  };
  if (code === "ENOENT") return new Error("git is not installed");
  const detail = String(stderr ?? "").trim();
  if (/not a git repository/i.test(detail)) {
    return new Error(`${targets.join(", ")} is not inside a git repository`);
  }
  return new Error(`git failed: ${detail || message}`);
};

const gitFiles = (targets: string[], ...options: string[]): string[] => {
  try {
    return execFileSync(
      "git",
      ["ls-files", "-z", "--cached", ...options, "--", ...targets],
      {
        encoding: "utf8",
        maxBuffer: 1024 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      },
    )
      .split("\0")
      .filter(Boolean);
  } catch (error) {
    throw gitError(error, targets);
  }
};

export const findJavaScript = (target: string | string[] = "."): string[] => {
  const given = [target].flat().filter(Boolean);
  const targets = given.length ? given : ["."];
  const missing = targets.find((item) => !fs.existsSync(item));
  if (missing) throw new Error(`${missing} does not exist`);

  const ignored = new Set(
    gitFiles(targets, "--ignored", "--exclude-per-directory=.tsonlyignore"),
  );
  return gitFiles(targets).filter(
    (file) => isJavaScript(file) && !ignored.has(file) && fs.existsSync(file),
  );
};

/** Escapes a path so a .gitignore-style line matches only that file. */
const toPattern = (file: string): string =>
  `/${file.replace(/^[#!]|[*?[\]\\]/g, "\\$&")}`;

/**
 * Writes a .tsonlyignore listing every JavaScript file there is today, so that
 * only new ones fail. Returns the files it listed.
 */
export const init = (): string[] => {
  const ignoreFile = ".tsonlyignore";
  if (fs.existsSync(ignoreFile))
    throw new Error(
      `${ignoreFile} already exists. --init only creates the first one.
To keep a new file as JavaScript, add its path to it. To start over, delete it and run --init again.`,
    );
  const files = findJavaScript();
  fs.writeFileSync(
    ignoreFile,
    [
      "# JavaScript files that existed when ts-only was added.",
      "# Convert them to TypeScript and delete their line.",
      ...files.map(toPattern),
    ].join("\n") + "\n",
  );
  return files;
};
