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

export const suggestion = (file: string): string => {
  const rename = `Rename it to ${baseName(typescriptName(file))}, or add it to .tsonlyignore if it has to stay JavaScript.`;
  return CONFIG_FILE.test(baseName(file))
    ? `${rename} Tools only load a TypeScript config with a loader (ESLint needs jiti) or on Node 22.18+.`
    : rename;
};

export const countLabel = (count: number): string =>
  `${count} JavaScript file${count === 1 ? "" : "s"}`;

/** The text of the pull request annotation the GitHub Action writes for a file. */
export const annotation = (file: string): string =>
  `${file} is JavaScript. ${suggestion(file)}`;

export type Report = { ok: boolean; lines: string[] };

/** What the CLI prints: errors when there are files, a confirmation when there are none. */
export const report = (files: string[]): Report =>
  files.length
    ? {
        ok: false,
        lines: [
          `🚨 ${countLabel(files.length)} found:`,
          ...files.map((file) => `  ${file}: ${suggestion(file)}`),
        ],
      }
    : { ok: true, lines: ["✅ No JavaScript files found."] };
