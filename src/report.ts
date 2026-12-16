// Everything the user reads, with no Node imports so the website demo runs this
// very code in the browser. If it changes here, the CLI and the demo change together.

const RENAMES: Record<string, string> = {
  ".js": ".ts",
  ".jsx": ".tsx",
  ".mjs": ".mts",
  ".cjs": ".cts",
};

const CONFIG_FILE = /\.config\.[cm]?jsx?$|^\.[\w-]+rc\.[cm]?js$/;

const baseName = (file: string): string =>
  file.slice(file.lastIndexOf("/") + 1);

const extension = (file: string): string => {
  const name = baseName(file);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot) : "";
};

export const isJavaScript = (file: string): boolean =>
  Object.hasOwn(RENAMES, extension(file));

/** The TypeScript name of a JavaScript file: `a/b.mjs` becomes `a/b.mts`. */
export const typescriptName = (file: string): string => {
  const ext = extension(file);
  return `${file.slice(0, file.length - ext.length)}${RENAMES[ext]}`;
};

const isConfig = (file: string): boolean => CONFIG_FILE.test(baseName(file));

const CONFIG_HINT =
  "Tools only load a TypeScript config with a loader (ESLint needs jiti) or on Node 22.18+.";

export const suggestion = (file: string): string => {
  const rename = `Rename it to ${baseName(typescriptName(file))}, or add it to .tsonlyignore if it has to stay JavaScript.`;
  return isConfig(file) ? `${rename} ${CONFIG_HINT}` : rename;
};

export const countLabel = (count: number): string =>
  `${count} JavaScript file${count === 1 ? "" : "s"}`;

/** The text of the pull request annotation the GitHub Action writes for a file. */
export const annotation = (file: string): string =>
  `${file} is JavaScript. ${suggestion(file)}`;

/** A line of a `.tsonlyignore` that no JavaScript file needs any more, and why. */
export type UnusedLine = {
  file: string;
  line: number;
  pattern: string;
  reason: string;
};

const NO_JAVASCRIPT = "matches no JavaScript file";

/** The path a pattern names, or undefined if it is a folder (`old/`) or has wildcards (`*.js`). */
const literalPath = (pattern: string): string | undefined =>
  pattern.endsWith("/") || /[*?[]/.test(pattern.replace(/\\./g, ""))
    ? undefined
    : pattern.replace(/\\(.)/g, "$1");

/** Like .gitignore: a path with a slash is anchored to its folder, a bare name matches anywhere. */
const isNamedBy =
  (path: string) =>
  (file: string): boolean =>
    path.includes("/")
      ? file === path.replace(/^\//, "")
      : baseName(file) === path;

/** The names a JavaScript file can have once migrated: `a.js` may become `a.ts` or `a.tsx`. */
const migratedNames = (path: string): string[] => {
  const stem = path.slice(0, path.length - extension(path).length);
  return [typescriptName(path), `${stem}.ts`, `${stem}.tsx`];
};

const reasonForMatch = (file: string): string => {
  // It does match, but .gitignore rules let a later line decide.
  if (isJavaScript(file)) return "another line decides for this file";
  return /\.[cm]?tsx?$/.test(file) ? "already TypeScript" : "not JavaScript";
};

/** Why a line of a .tsonlyignore is unused, given the files git tracks in its folder. */
export const unusedReason = (pattern: string, files: string[]): string => {
  const path = literalPath(pattern);
  if (path === undefined) return NO_JAVASCRIPT;
  const match = files.find(isNamedBy(path));
  if (match) return reasonForMatch(match);
  const migrated = isJavaScript(path)
    ? migratedNames(path).flatMap((name) => files.filter(isNamedBy(name)))
    : [];
  const [renamed] = migrated;
  if (renamed) return `migrated to ${baseName(renamed)}`;
  // `old` can also name a folder.
  const folder = `/${path.replace(/^\//, "")}/`;
  return files.some((file) => `/${file}`.includes(folder))
    ? NO_JAVASCRIPT
    : "matches no file";
};

export const unusedLabel = (count: number): string =>
  `${count} unused line${count === 1 ? "" : "s"} in .tsonlyignore`;

/** The text of the pull request annotation for an unused line. */
export const unusedMessage = ({ pattern, reason }: UnusedLine): string =>
  `${pattern}: ${reason}. Delete the line.`;

export type Style =
  | "red"
  | "green"
  | "yellow"
  | "cyan"
  | "dim"
  | "name"
  | "pass"
  | "fail";

/** Colours a text, or leaves it as it is: the report reads the same without colours. */
export type Paint = (style: Style, text: string) => string;

const plain: Paint = (_, text) => text;

/** What a check found. `total` counts every file git tracks, JavaScript or not. */
export type Result = {
  files: string[];
  unused: UnusedLine[];
  ignored: string[];
  total: number;
};

/** How to show it. Piped output has no header or time, and a passing check is one line. */
export type Display = {
  paint?: Paint;
  /** The line above the result: the version and the folder. */
  header?: { version: string; folder: string };
  milliseconds?: number;
  /** Show the ignored files and the summary of a passing check, rather than one line. */
  full?: boolean;
};

export type Report = { ok: boolean; lines: string[] };

const LISTED = 20;

const styledPath = (file: string, paint: Paint): string => {
  const name = baseName(file);
  const folder = file.slice(0, file.length - name.length);
  return folder ? `${paint("dim", folder)}${name}` : name;
};

export const headerLine = (
  { version, folder }: { version: string; folder: string },
  paint: Paint = plain,
): string => `${paint("name", "TS-ONLY")} ${paint("dim", `v${version}  ${folder}`)}`;

const headerSection = (header: Display["header"], paint: Paint): string[] =>
  header ? ["", headerLine(header, paint), ""] : [];

const javaScriptSection = (files: string[], paint: Paint): string[] => {
  if (!files.length) return [];
  const one = files.length === 1;
  const advice = `${one ? "Rename it, or add it" : "Rename them, or add them"} to ${paint("cyan", ".tsonlyignore")} if ${one ? "it has" : "they have"} to stay JavaScript.`;
  return [
    `${paint("fail", "FAIL")} ${paint("red", `${countLabel(files.length)} found`)}`,
    "",
    ...files.map(
      (file) =>
        `  ${paint("red", "✗")} ${styledPath(file, paint)} ${paint("dim", "→")} ${paint("green", baseName(typescriptName(file)))}`,
    ),
    "",
    `  ${advice}`,
    ...(files.some(isConfig) ? [`  ${CONFIG_HINT}`] : []),
    "",
  ];
};

const longest = (texts: string[]): number =>
  Math.max(...texts.map(({ length }) => length));

const unusedSection = (unused: UnusedLine[], paint: Paint): string[] => {
  if (!unused.length) return [];
  const places = unused.map(({ file, line }) => `${file}:${line}`);
  const placeWidth = longest(places);
  const patternWidth = longest(unused.map(({ pattern }) => pattern));
  return [
    `${paint("fail", "FAIL")} ${paint("red", unusedLabel(unused.length))}`,
    "",
    ...unused.map(({ pattern, reason }, index) => {
      const place = (places[index] ?? "").padEnd(placeWidth);
      return `  ${paint("red", "✗")} ${paint("dim", place)}  ${pattern.padEnd(patternWidth)}  ${paint("yellow", reason)}`;
    }),
    "",
    `  Delete ${unused.length === 1 ? "this line" : "these lines"} from ${paint("cyan", ".tsonlyignore")}.`,
    "",
  ];
};

const ignoredSection = (ignored: string[], paint: Paint): string[] => {
  if (!ignored.length) return [];
  const more = ignored.length - LISTED;
  return [
    paint("yellow", "Ignored by .tsonlyignore"),
    ...ignored
      .slice(0, LISTED)
      .map((file) => `  ${paint("yellow", "○")} ${styledPath(file, paint)}`),
    ...(more > 0 ? [paint("dim", `  … and ${more} more`)] : []),
    "",
  ];
};

/** `1 failed`, `38 passed` and `2 ignored`, leaving out the failed and ignored when there are none. */
const counts = ({ files, ignored, total }: Result, paint: Paint): string[] => [
  ...(files.length ? [paint("red", `${files.length} failed`)] : []),
  paint("green", `${total - files.length - ignored.length} passed`),
  ...(ignored.length ? [paint("yellow", `${ignored.length} ignored`)] : []),
];

const summary = (result: Result, paint: Paint, milliseconds?: number): string[] => {
  const { unused, total } = result;
  const row = (label: string, value: string): string =>
    `${paint("dim", label.padStart(6))}  ${value}`;
  const lines = `${unused.length} unused line${unused.length === 1 ? "" : "s"}`;
  return [
    row(
      "Files",
      `${counts(result, paint).join(paint("dim", " | "))} ${paint("dim", `(${total})`)}`,
    ),
    ...(unused.length ? [row("Ignore", paint("red", lines))] : []),
    ...(milliseconds === undefined ? [] : [row("Time", `${milliseconds}ms`)]),
  ];
};

const PASSED = "No JavaScript files found";

const passedLine = (result: Result, paint: Paint): string =>
  `${paint("green", "✓")} ${paint("green", PASSED)} (${counts(result, paint).join(", ")})`;

const passedSection = (ignored: string[], paint: Paint): string[] => [
  `${paint("pass", "PASS")} ${paint("green", PASSED)}`,
  "",
  ...ignoredSection(ignored, paint),
];

/** What the CLI prints: errors for JavaScript files and unused ignore lines, or a confirmation. */
export const report = (
  result: Result,
  { paint = plain, header, milliseconds, full = false }: Display = {},
): Report => {
  const { files, unused, ignored } = result;
  const ok = !files.length && !unused.length;
  if (ok && !full) return { ok, lines: [passedLine(result, paint)] };
  const sections = ok
    ? passedSection(ignored, paint)
    : [...javaScriptSection(files, paint), ...unusedSection(unused, paint)];
  return {
    ok,
    lines: [
      ...headerSection(header, paint),
      ...sections,
      ...summary(result, paint, milliseconds),
    ],
  };
};
