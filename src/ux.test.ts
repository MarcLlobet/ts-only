// What the user sees, case by case: the real CLI runs in a real repository, and
// the whole screen is compared, with the stream it goes to and the exit code.
// A change in any message shows up here as a diff to approve. The details of
// each part (reasons, colours, plurals) have their own tests in report.test.ts.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { packageVersion } from "./version.ts";

// A git hook exports GIT_DIR and friends, which would point the repos below at the real one.
Object.keys(process.env)
  .filter((name) => name.startsWith("GIT_"))
  // eslint-disable-next-line functional/immutable-data -- the only way to unset an env var
  .forEach((name) => delete process.env[name]);

const cli = fileURLToPath(new URL("./cli.ts", import.meta.url));

// Makes the process believe that it writes to a terminal with colours, on any system.
const TERMINAL = `data:text/javascript,${encodeURIComponent(
  "for (const s of [process.stdout, process.stderr]) { s.isTTY = true; s.hasColors = () => true; }",
)}`;

type Where = "terminal" | "pipe";

type Case = {
  /** The files git tracks, with their content. Without them, the folder is not a repository. */
  files?: Record<string, string>;
  args?: string[];
  where: Where;
  env?: NodeJS.ProcessEnv;
  exit: 0 | 1 | 2;
  /** The whole screen. In a terminal, what comes after the header. */
  screen: string;
};

const makeFolder = (files?: Record<string, string>): string => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ts-only-ux-")));
  if (!files) return dir;
  execFileSync("git", ["init", "-q"], { cwd: dir });
  Object.entries(files).forEach(([file, content]) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  });
  execFileSync("git", ["add", "-A"], { cwd: dir });
  return dir;
};

// No colour settings from outside, and a home folder that is never above the
// temporary one (on Windows it is), so the header shows the whole path.
const baseEnv = (): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !["FORCE_COLOR", "NO_COLOR"].includes(name),
    ),
  ),
  HOME: path.resolve("/no-home"),
  USERPROFILE: path.resolve("/no-home"),
});

const run = ({ files, args = [], where, env }: Case) => {
  const dir = makeFolder(files);
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [...(where === "terminal" ? ["--import", TERMINAL] : []), cli, ...args],
    { cwd: dir, encoding: "utf8", env: { ...baseEnv(), ...env } },
  );
  return { dir, status, stdout, stderr };
};

/** The time changes on every run. */
const steady = (text: string): string =>
  text.replace(/\d+ms$/m, "Nms").trimEnd();

/** What starts a colour in a terminal. */
const ESCAPE = "\u001b[";

const withoutColors = (text: string): string =>
  text
    .split(ESCAPE)
    .map((part, index) => (index ? part.replace(/^[\d;]*m/, "") : part))
    .join("");

/** A file's lines. */
const lines = (...content: string[]): string => [...content, ""].join(os.EOL);

/** Text in a template literal, without the line break it starts with. */
const screen = (text: string): string => text.replace(/^\n/, "").trimEnd();

const CASES: Record<string, Case> = {
  // ---- it passes ----------------------------------------------------------
  "only TypeScript": {
    files: { "a.ts": "", "src/b.tsx": "" },
    where: "terminal",
    env: { NO_COLOR: "1" },
    exit: 0,
    screen: screen(`
PASS No JavaScript files found

 Files  2 passed (2)
  Time  Nms`),
  },
  "JavaScript that .tsonlyignore keeps is listed": {
    files: {
      ".tsonlyignore": lines("legacy.js", "scripts/"),
      "legacy.js": "",
      "scripts/deploy.cjs": "",
      "a.ts": "",
    },
    where: "terminal",
    env: { NO_COLOR: "1" },
    exit: 0,
    screen: screen(`
PASS No JavaScript files found

Ignored by .tsonlyignore
  ○ legacy.js
  ○ scripts/deploy.cjs

 Files  2 passed | 2 ignored (4)
  Time  Nms`),
  },
  "a repository with no files yet passes, and says it checked none": {
    files: {},
    where: "terminal",
    env: { NO_COLOR: "1" },
    exit: 0,
    screen: screen(`
PASS No JavaScript files found

 Files  0 passed (0)
  Time  Nms`),
  },
  "only the paths it is given count": {
    files: { "a.js": "", "src/b.ts": "" },
    args: ["src"],
    where: "pipe",
    exit: 0,
    screen: "✓ No JavaScript files found (1 passed)",
  },
  "passing in CI or a pipe is one line": {
    files: { ".tsonlyignore": "a.js\n", "a.js": "", "b.ts": "" },
    where: "pipe",
    exit: 0,
    screen: "✓ No JavaScript files found (2 passed, 1 ignored)",
  },

  // ---- it fails -----------------------------------------------------------
  "one JavaScript file": {
    files: { "prova.js": "" },
    where: "terminal",
    env: { NO_COLOR: "1" },
    exit: 1,
    screen: screen(`
FAIL 1 JavaScript file found

  ✗ prova.js → prova.ts

  Rename it, or add it to .tsonlyignore if it has to stay JavaScript.

 Files  1 failed | 0 passed (1)
  Time  Nms`),
  },
  "several files, with the advice once": {
    files: { "a.js": "", "src/b.jsx": "", "src/c.mjs": "", "src/d.cjs": "", "e.ts": "" },
    where: "pipe",
    exit: 1,
    screen: screen(`
FAIL 4 JavaScript files found

  ✗ a.js → a.ts
  ✗ src/b.jsx → b.tsx
  ✗ src/c.mjs → c.mts
  ✗ src/d.cjs → d.cts

  Rename them, or add them to .tsonlyignore if they have to stay JavaScript.

 Files  4 failed | 1 passed (5)`),
  },
  "a config file adds what TypeScript configs need": {
    files: { "vite.config.mjs": "" },
    where: "pipe",
    exit: 1,
    screen: screen(`
FAIL 1 JavaScript file found

  ✗ vite.config.mjs → vite.config.mts

  Rename it, or add it to .tsonlyignore if it has to stay JavaScript.
  Tools only load a TypeScript config with a loader (ESLint needs jiti) or on Node 22.18+.

 Files  1 failed | 0 passed (1)`),
  },
  "lines that .tsonlyignore doesn't need, each with its reason": {
    files: {
      ".tsonlyignore": lines(
        "# Kept",
        "legacy.js",
        "fitxerABC.ts",
        "migrat.js",
        "no-existeix.js",
        "old/",
      ),
      "legacy.js": "",
      "fitxerABC.ts": "",
      "migrat.ts": "",
      "old/x.ts": "",
    },
    where: "pipe",
    exit: 1,
    screen: screen(`
FAIL 4 unused lines in .tsonlyignore

  ✗ .tsonlyignore:3  fitxerABC.ts    already TypeScript
  ✗ .tsonlyignore:4  migrat.js       migrated to migrat.ts
  ✗ .tsonlyignore:5  no-existeix.js  matches no file
  ✗ .tsonlyignore:6  old/            matches no JavaScript file

  Delete these lines from .tsonlyignore.

 Files  4 passed | 1 ignored (5)
Ignore  4 unused lines`),
  },
  "a file still being migrated, in both languages, keeps its line": {
    files: { ".tsonlyignore": "migrat.js\n", "migrat.js": "", "migrat.ts": "" },
    where: "pipe",
    exit: 0,
    screen: "✓ No JavaScript files found (2 passed, 1 ignored)",
  },
  "JavaScript and an unused line at once": {
    files: { ".tsonlyignore": "gone.js\n", "a.js": "" },
    where: "pipe",
    exit: 1,
    screen: screen(`
FAIL 1 JavaScript file found

  ✗ a.js → a.ts

  Rename it, or add it to .tsonlyignore if it has to stay JavaScript.

FAIL 1 unused line in .tsonlyignore

  ✗ .tsonlyignore:1  gone.js  matches no file

  Delete this line from .tsonlyignore.

 Files  1 failed | 1 passed (2)
Ignore  1 unused line`),
  },

  // ---- it can't run -------------------------------------------------------
  "outside a repository": {
    where: "terminal",
    env: { NO_COLOR: "1" },
    exit: 2,
    screen: screen(`
ERROR This folder is not inside a git repository

  ts-only checks the files git tracks. Run git init and git add . first.`),
  },
  "outside a repository, in CI": {
    where: "pipe",
    exit: 2,
    screen: screen(`
ts-only: this folder is not inside a git repository
ts-only checks the files git tracks. Run git init and git add . first.`),
  },
  "git is not installed": {
    files: { "a.ts": "" },
    where: "terminal",
    env: { NO_COLOR: "1", PATH: "", Path: "" },
    exit: 2,
    screen: "ERROR Git is not installed",
  },
  "a path that doesn't exist": {
    files: { "a.ts": "" },
    args: ["nope"],
    where: "pipe",
    exit: 2,
    screen: "ts-only: nope does not exist",
  },
  "an option that doesn't exist": {
    files: { "a.ts": "" },
    args: ["--fix"],
    where: "terminal",
    env: { NO_COLOR: "1" },
    exit: 2,
    screen: "ERROR --fix is not an option. See ts-only --help",
  },
  "two commands at once": {
    files: { "a.ts": "" },
    args: ["--init", "--install-skill"],
    where: "pipe",
    exit: 2,
    screen: "ts-only: --init and --install-skill are separate commands: give one",
  },
  "an option without its value": {
    files: { "a.ts": "" },
    args: ["--install-skill", "--dir"],
    where: "pipe",
    exit: 2,
    screen: "ts-only: --dir needs a value, as in --dir .claude/skills",
  },

  // ---- --init -------------------------------------------------------------
  "--init says what it wrote": {
    files: { "a.js": "", "b.jsx": "" },
    args: ["--init"],
    where: "pipe",
    exit: 0,
    screen:
      "Created .tsonlyignore with 2 JavaScript files. New JavaScript files will fail from now on.",
  },
  "--init doesn't overwrite the .tsonlyignore there is": {
    files: { ".tsonlyignore": "a.js\n", "a.js": "" },
    args: ["--init"],
    where: "pipe",
    exit: 2,
    screen: screen(`
ts-only: .tsonlyignore already exists. --init only creates the first one.
To keep a new file as JavaScript, add its path to it. To start over, delete it and run --init again.`),
  },
};

Object.entries(CASES).forEach(([name, scenario]) =>
  test(`${name} (${scenario.where}, exit ${scenario.exit})`, () => {
    const { dir, status, stdout, stderr } = run(scenario);
    // What went well goes to the standard output, what didn't to the standard error.
    const [used, other] = scenario.exit ? [stderr, stdout] : [stdout, stderr];
    const header =
      scenario.where === "terminal"
        ? `
TS-ONLY v${packageVersion()}  ${dir}

`
        : "";
    assert.equal(steady(used), `${header}${scenario.screen}`);
    assert.equal(other, "", "nothing goes to the other stream");
    assert.equal(status, scenario.exit);
  }),
);

const FAILING: Case = {
  files: { ".tsonlyignore": lines("b.js", "gone.js"), "src/a.js": "", "b.js": "" },
  where: "terminal",
  exit: 1,
  screen: "",
};

test("in a terminal there are colours, and without them the text is the same", () => {
  const colored = run(FAILING);
  const plain = run({ ...FAILING, env: { NO_COLOR: "1" } });
  assert.ok(colored.stderr.includes(`${ESCAPE}30;41m FAIL ${ESCAPE}0m`));
  assert.ok(!plain.stderr.includes(ESCAPE));
  const normal = ({ dir, stderr }: { dir: string; stderr: string }): string =>
    // A coloured label has a space on each side.
    steady(withoutColors(stderr).replace(dir, "DIR")).replace(
      /^ (TS-ONLY|FAIL) /gm,
      "$1",
    );
  assert.equal(normal(colored), normal(plain));
});

test("a pipe has no colours unless they are forced", () => {
  const piped: Case = { ...FAILING, where: "pipe" };
  assert.ok(!run(piped).stderr.includes(ESCAPE));
  const forced = run({ ...piped, env: { FORCE_COLOR: "1" } });
  assert.ok(forced.stderr.includes(ESCAPE));
});

test("in a Git hook, passing is one line and failing shows everything", () => {
  const execPath = execFileSync("git", ["--exec-path"], { encoding: "utf8" });
  const env = { NO_COLOR: "1", GIT_EXEC_PATH: execPath.trim() };
  const passing = run({ ...FAILING, files: { "a.ts": "" }, env });
  assert.equal(passing.stdout.trim(), "✓ No JavaScript files found (1 passed)");
  const failing = run({ ...FAILING, env });
  assert.equal(failing.status, 1);
  assert.match(failing.stderr, /✗ src\/a\.js → a\.ts/);
  assert.match(failing.stderr, /^ Files {2}1 failed \| 1 passed \| 1 ignored \(3\)$/m);
});
