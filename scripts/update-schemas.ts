// Re-downloads the JSON schemas that site/schemas.test.ts validates the documented
// configs against. The files are committed, so the test stays offline.
// Run it with `pnpm run schemas:update` and review the diff.
import fs from "node:fs/promises";

// Where each schema comes from. URLs come from https://www.schemastore.org/api/json/catalog.json.
export const SCHEMAS: Record<string, string> = {
  "github-workflow": "https://www.schemastore.org/github-workflow.json",
  "gitlab-ci":
    "https://gitlab.com/gitlab-org/gitlab-foss/-/raw/master/app/assets/javascripts/editor/schema/ci.json",
  circleci: "https://www.schemastore.org/circleciconfig.json",
  "bitbucket-pipelines":
    "https://api.bitbucket.org/schemas/pipelines-configuration",
  "azure-pipelines":
    "https://raw.githubusercontent.com/microsoft/azure-pipelines-vscode/master/service-schema.json",
  lefthook:
    "https://raw.githubusercontent.com/evilmartians/lefthook/master/schema.json",
  "pre-commit-config": "https://www.schemastore.org/pre-commit-config.json",
  "package-json": "https://www.schemastore.org/package.json",
  "lint-staged": "https://www.schemastore.org/lintstagedrc.schema.json",
  "vscode-tasks": "https://www.schemastore.org/task.json",
  // Referenced by the schemas above ($ref), vendored so that validation stays offline.
  "circleci-config":
    "https://raw.githubusercontent.com/CircleCI-Public/circleci-yaml-language-server/refs/heads/main/schema.json",
  prettierrc: "https://www.schemastore.org/prettierrc.json",
  "pre-commit-hooks": "https://www.schemastore.org/pre-commit-hooks.json",
  ava: "https://www.schemastore.org/ava.json",
  eslintrc: "https://www.schemastore.org/eslintrc.json",
  jscpd: "https://www.schemastore.org/jscpd.json",
  madge: "https://www.schemastore.org/madge.json",
  nodemon: "https://www.schemastore.org/nodemon.json",
  "semantic-release": "https://www.schemastore.org/semantic-release.json",
  stylelintrc: "https://www.schemastore.org/stylelintrc.json",
  "partial-eslint-plugins":
    "https://www.schemastore.org/partial-eslint-plugins.json",
  quikrun: "https://www.schemastore.org/quikrun.json",
};

const download = async ([name, url]: [string, string]): Promise<void> => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${name}: ${url} answered ${response.status}`);
  }
  const schema: unknown = await response.json();
  await fs.writeFile(
    new URL(`../site/schemas/${name}.json`, import.meta.url),
    [JSON.stringify(schema, null, 2), ""].join("\n"),
  );
  console.log(`${name} <- ${url}`);
};

if (import.meta.main) {
  await fs.mkdir(new URL("../site/schemas/", import.meta.url), {
    recursive: true,
  });
  await Promise.all(Object.entries(SCHEMAS).map(download));
}
