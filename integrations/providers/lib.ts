// Shared helpers: pull the documented CI examples out of the Markdown, build
// throwaway git repositories around them, and run the real provider tooling.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

export const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

// A git hook exports GIT_DIR and friends, which would point the repos below at the real one.
const cleanEnv: Record<string, string> = Object.fromEntries(
  Object.entries(process.env).filter((entry): entry is [string, string] => {
    const [name, value] = entry;
    return !name.startsWith("GIT_") && typeof value === "string";
  }),
);

export type Result = { status: number | null; output: string };

export const run = (
  command: string,
  args: string[],
  options: { cwd?: string; env?: Record<string, string> } = {},
): Result => {
  const { status, stdout, stderr, error } = spawnSync(command, args, {
    cwd: options.cwd,
    env: { ...cleanEnv, ...options.env },
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  return {
    status: error ? null : status,
    output: `${stdout}${stderr}${error ? String(error) : ""}`,
  };
};

type Example = { lang: string; label: string; code: string };

const examples = (page: string): Example[] =>
  [
    ...fs
      .readFileSync(path.join(root, "docs", `${page}.md`), "utf8")
      .matchAll(/^```(\S*)(?: \[([^\]]+)\])?\n([\s\S]*?)\n```$/gm),
  ].map(([, lang = "", label = "", code = ""]) => ({ lang, label, code }));

export const docsExample = (
  label: string,
  page = "integrations/ci",
): string => {
  const found = examples(page).find((item) => item.label === label);
  if (!found) throw new Error(`${label} is missing from docs/${page}.md`);
  return found.code;
};

// The unlabeled examples are fragments: pick one by what it contains.
export const docsFragment = (
  includes: string[],
  page = "integrations/ci",
): string => {
  const found = examples(page).find(
    (item) => !item.label && includes.every((text) => item.code.includes(text)),
  );
  if (!found) throw new Error(`no fragment with ${includes.join(", ")}`);
  return found.code;
};

export type Files = Record<string, string>;

export const clean: Files = {
  "package.json": `{ "name": "fixture", "private": true }
`,
  "src/index.ts": "export const answer: number = 42;\n",
};
export const dirty: Files = {
  ...clean,
  "src/legacy.js": "module.exports = 42;\n",
};

const git = (cwd: string, args: string[]): void => {
  const { status, output } = run("git", args, { cwd });
  if (status !== 0) throw new Error(`git ${args.join(" ")}: ${output}`);
};

// A real git repository with the files committed. origin points at a plausible
// URL because some local runners read the remote.
export const makeRepo = (files: Files, remote: string): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-provider-"));
  Object.entries(files).forEach(([file, content]) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  });
  git(dir, ["init", "-q", "-b", "main"]);
  git(dir, ["remote", "add", "origin", remote]);
  git(dir, ["add", "."]);
  git(dir, [
    "-c",
    "user.name=fixture",
    "-c",
    "user.email=fixture@example.com",
    "commit",
    "-q",
    "-m",
    "fixture",
  ]);
  return dir;
};

// The action's own sources, so `uses: ./` runs the code of this branch.
export const actionFiles = (): Files =>
  Object.fromEntries(
    [
      "action.yml",
      "package.json",
      ...fs
        .readdirSync(path.join(root, "src"))
        .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
        .map((file) => `src/${file}`),
    ].map((file) => [file, fs.readFileSync(path.join(root, file), "utf8")]),
  );

// Every `script:` list of a YAML pipeline (GitLab, Bitbucket, Azure steps), in order.
const scriptsIn = (node: unknown): string[] => {
  if (Array.isArray(node)) return node.flatMap(scriptsIn);
  if (!node || typeof node !== "object") return [];
  return Object.entries(node).flatMap(([key, value]) =>
    key === "script" && Array.isArray(value)
      ? value.map(String)
      : scriptsIn(value),
  );
};

export const scriptCommands = (yaml: string): string[] =>
  scriptsIn(parseYaml(yaml));

// `docker run` flags that make the container look like a CI agent: the job runs
// as the user who owns the checkout, with a writable HOME for npx.
export const asHostUser = (): string[] => [
  "--user",
  `${process.getuid?.() ?? 0}:${process.getgid?.() ?? 0}`,
  "-e",
  "HOME=/tmp",
];

export const inImage = (
  image: string,
  repo: string,
  script: string,
  flags: string[] = [],
): Result =>
  run("docker", [
    "run",
    "--rm",
    "-v",
    `${repo}:/work`,
    "-w",
    "/work",
    ...flags,
    image,
    "sh",
    "-c",
    script,
  ]);
