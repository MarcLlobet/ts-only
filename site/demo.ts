// The state of the demo repository and what ts-only says about it. No DOM here,
// so it is tested like the rest of the code. The wording comes from src/report.ts,
// the same module the CLI uses.
import {
  annotation,
  isJavaScript,
  report,
  typescriptName,
  type Report,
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

export const removeFile = (repo: Repo, file: string): Repo => ({
  files: repo.files.filter((item) => item !== file),
  ignored: repo.ignored.filter((item) => item !== file),
});

export const renameToTypeScript = (repo: Repo, file: string): Repo => ({
  files: repo.files.map((item) =>
    item === file ? typescriptName(file) : item,
  ),
  ignored: repo.ignored.filter((item) => item !== file),
});

export const ignoreFile = (repo: Repo, file: string): Repo =>
  repo.ignored.includes(file)
    ? repo
    : { ...repo, ignored: [...repo.ignored, file] };

/** Sorted, because `git ls-files` lists paths in order. */
export const javaScriptFiles = ({ files, ignored }: Repo): string[] =>
  files.filter((file) => isJavaScript(file) && !ignored.includes(file)).sort();

export const run = (repo: Repo): Report => report(javaScriptFiles(repo));

/** What the GitHub Action writes on the pull request, one entry per failing file. */
export const annotations = (repo: Repo): { file: string; message: string }[] =>
  javaScriptFiles(repo).map((file) => ({ file, message: annotation(file) }));

/** What the demo repository's .tsonlyignore would contain, one anchored path per line. */
export const ignoreFileLines = ({ ignored }: Repo): string[] =>
  ignored.map((file) => `/${file}`);
