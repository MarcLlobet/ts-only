// The configuration snippets the documentation shows, kept as real files under
// docs/snippets/<id>/<where the file goes>. The pages, the landing page and the
// end-to-end tests all read these same files, so nothing is copied out of
// Markdown and nothing can drift.
import fs from "node:fs";
import path from "node:path";

const DIR = path.resolve(import.meta.dirname, "../docs/snippets");

export type Snippet = { file: string; code: string };

/** The one file in docs/snippets/<id>: its path inside the folder, and its content. */
export const readSnippet = (id: string): Snippet => {
  const dir = path.join(DIR, id);
  if (!fs.existsSync(dir))
    throw new Error(`No snippet "${id}" in docs/snippets`);
  const files = fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(dir, path.join(entry.parentPath, entry.name)),
    );
  const [file, ...others] = files;
  if (!file || others.length)
    throw new Error(
      `docs/snippets/${id} must hold exactly one file, it holds ${files.length}`,
    );
  return { file, code: fs.readFileSync(path.join(dir, file), "utf8") };
};

/** Just the content of a snippet, for tests that write it into a throwaway repository. */
export const snippet = (id: string): string => readSnippet(id).code;

/** Every snippet folder. */
export const snippetIds = (): string[] =>
  [...fs.readdirSync(DIR)].sort((a, b) => a.localeCompare(b));
