// Re-downloads the three JSON schemas that e2e/schemas/schemas.test.ts validates the
// documented configs against (only the tools with no runner to execute). They are
// committed minified, so the test stays offline. `pnpm run schemas:update`, review the diff.
import fs from "node:fs/promises";

const SCHEMAS: Record<string, string> = {
  "bitbucket-pipelines":
    "https://api.bitbucket.org/schemas/pipelines-configuration",
  "azure-pipelines":
    "https://raw.githubusercontent.com/microsoft/azure-pipelines-vscode/master/service-schema.json",
  "vscode-tasks": "https://www.schemastore.org/task.json",
};

await Promise.all(
  Object.entries(SCHEMAS).map(async ([name, url]) => {
    const response = await fetch(url);
    if (!response.ok)
      throw new Error(`${name}: ${url} answered ${response.status}`);
    const schema: unknown = await response.json();
    await fs.writeFile(
      new URL(`./${name}.json`, import.meta.url),
      [JSON.stringify(schema), ""].join("\n"),
    );
    console.log(`${name} <- ${url}`);
  }),
);
