import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const RENAMES: Record<string, string> = {
  ".js": ".ts",
  ".jsx": ".tsx",
  ".mjs": ".mts",
  ".cjs": ".cts",
};

const CONFIG_FILE = /\.config\.[cm]?jsx?$|^\.[\w-]+rc\.[cm]?js$/;

const IGNORE = "add it to .tsonlyignore if it has to stay JavaScript";

export const suggestion = (file: string): string => {
  const ext = path.extname(file);
  const name = path.basename(file);
  const rename = `Rename it to ${path.basename(file, ext)}${RENAMES[ext]}, or ${IGNORE}.`;
  return CONFIG_FILE.test(name)
    ? `${rename} Tools only load a TypeScript config with a loader (ESLint needs jiti) or on Node 22.18+.`
    : rename;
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
    const { code, stderr } = error as {
      code?: string;
      stderr?: Buffer | string;
    };
    if (code === "ENOENT") throw new Error("git is not installed");
    const message = String(stderr ?? "").trim();
    if (/not a git repository/i.test(message)) {
      throw new Error(`${targets.join(", ")} is not inside a git repository`);
    }
    throw new Error(`git failed: ${message || (error as Error).message}`);
  }
};

export const findJavaScript = (target: string | string[] = "."): string[] => {
  const targets = (Array.isArray(target) ? target : [target]).filter(Boolean);
  if (!targets.length) targets.push(".");
  for (const item of targets) {
    if (!fs.existsSync(item)) throw new Error(`${item} does not exist`);
  }
  const ignored = new Set(
    gitFiles(targets, "--ignored", "--exclude-per-directory=.tsonlyignore"),
  );
  return [...new Set(gitFiles(targets))].filter(
    (file) =>
      path.extname(file) in RENAMES &&
      !ignored.has(file) &&
      fs.existsSync(file),
  );
};

/** Escapes a path so a .gitignore-style line matches only that file. */
const toPattern = (file: string): string =>
  `/${file.replace(/[*?[\]\\]/g, "\\$&").replace(/^([#!])/, "\\$1")}`;

/**
 * Writes a .tsonlyignore listing every JavaScript file there is today, so that
 * only new ones fail. Returns the files it listed.
 */
export const init = (directory = "."): string[] => {
  const file = path.join(directory, ".tsonlyignore");
  if (fs.existsSync(file)) throw new Error(`${file} already exists`);
  const files = findJavaScript(directory);
  const header =
    "# JavaScript files that existed when ts-only was added.\n# Convert them to TypeScript and delete their line.\n";
  fs.writeFileSync(
    file,
    `${header}${files.map(toPattern).join("\n")}${files.length ? "\n" : ""}`,
  );
  return files;
};
