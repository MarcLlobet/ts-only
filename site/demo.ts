// The state of the demo repository and what ts-only says about it. No DOM here,
// so it is tested like the rest of the code. The wording comes from src/report.ts,
// the same module the CLI uses.
import {
  annotation,
  isJavaScript,
  report,
  typescriptName,
  unusedMessage,
  unusedReason,
  type Report,
  type UnusedLine,
} from "../src/report.ts";

export type Repo = { files: string[]; ignored: string[] };

export const initialRepo: Repo = {
  files: ["package.json", "tsconfig.json", "src/app.ts", "src/legacy.js"],
  ignored: [],
};

const isSegment = (segment: string): boolean =>
  /^[\w@.+-]+$/.test(segment) && !/^\.+$/.test(segment);

/** A path as git lists it: no leading `./` or `/`, no spaces, no `..`. */
export const parseName = (input: string): string | undefined => {
  const name = input.trim().replace(/^(\.\/|\/)+/, "");
  return name.split("/").every(isSegment) ? name : undefined;
};

export const addFile = (repo: Repo, input: string): Repo => {
  const name = parseName(input);
  return name && !repo.files.includes(name)
    ? { ...repo, files: [...repo.files, name] }
    : repo;
};

// Removing or renaming a file leaves its line in .tsonlyignore, as in real life.
// ts-only then says the line is unused, and deleting it is up to you.
export const removeFile = (repo: Repo, file: string): Repo => ({
  ...repo,
  files: repo.files.filter((item) => item !== file),
});

export const renameToTypeScript = (repo: Repo, file: string): Repo => ({
  ...repo,
  files: repo.files.map((item) =>
    item === file ? typescriptName(file) : item,
  ),
});

export const removeIgnoreLine = (repo: Repo, file: string): Repo => ({
  ...repo,
  ignored: repo.ignored.filter((item) => item !== file),
});

export const ignoreFile = (repo: Repo, file: string): Repo =>
  repo.ignored.includes(file)
    ? repo
    : { ...repo, ignored: [...repo.ignored, file] };

/** Sorted, because `git ls-files` lists paths in order. */
export const javaScriptFiles = ({ files, ignored }: Repo): string[] =>
  files.filter((file) => isJavaScript(file) && !ignored.includes(file)).sort();

/** The lines of the demo's .tsonlyignore that no JavaScript file needs. */
export const unusedLines = ({ files, ignored }: Repo): UnusedLine[] =>
  ignored
    .map((file, index) => ({
      file: ".tsonlyignore",
      line: index + 1,
      pattern: `/${file}`,
      reason: unusedReason(`/${file}`, files),
    }))
    .filter(
      ({ pattern }) =>
        !files.some((file) => isJavaScript(file) && `/${file}` === pattern),
    );

export const run = (repo: Repo): Report =>
  report({
    files: javaScriptFiles(repo),
    unused: unusedLines(repo),
    ignored: repo.files.filter(
      (file) => isJavaScript(file) && repo.ignored.includes(file),
    ),
    // git tracks the .tsonlyignore too, once there is one.
    total: repo.files.length + (repo.ignored.length ? 1 : 0),
  });

export type Annotation = { title: string; file: string; message: string };

/** What the GitHub Action writes on the pull request: one entry per JavaScript file and per unused line. */
export const annotations = (repo: Repo): Annotation[] => [
  ...javaScriptFiles(repo).map((file) => ({
    title: "JavaScript file",
    file,
    message: annotation(file),
  })),
  ...unusedLines(repo).map((item) => ({
    title: "Unused ignore line",
    file: `${item.file}:${item.line}`,
    message: unusedMessage(item),
  })),
];

/** What the demo repository's .tsonlyignore would contain, one anchored path per line. */
export const ignoreFileLines = ({ ignored }: Repo): string[] =>
  ignored.map((file) => `/${file}`);
