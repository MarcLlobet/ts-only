// Documented configuration is checked by a real tool wherever one exists (see
// REAL_TOOL). Bitbucket Pipelines, Azure Pipelines and the VS Code tasks file have
// no runner to execute, so those examples are validated against the vendor's
// JSON schema instead (vendored, so offline; refresh with `pnpm run schemas:update`).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import Ajv from "ajv";
import { parse as parseYaml } from "yaml";
import { examples, type Example } from "../lib.ts";

type Validator = { (data: unknown): boolean; errors?: unknown };
type AjvLike = {
  compile: (schema: object) => Validator;
  errorsText: (errors: never, options?: { separator?: string }) => string;
};

// ajv is CommonJS: its class is the default export under NodeNext typing.
const ajv = new (
  Ajv as unknown as { default: new (o: object) => AjvLike }
).default({
  strict: false,
  allowUnionTypes: true,
  allErrors: true,
  validateFormats: false,
  unicodeRegExp: false, // some vendor patterns are not valid in unicode mode
});

const validators = Object.fromEntries(
  ["bitbucket-pipelines", "azure-pipelines", "vscode-tasks"].map((name) => [
    name,
    ajv.compile(
      JSON.parse(
        fs.readFileSync(path.join(import.meta.dirname, `${name}.json`), "utf8"),
      ) as object,
    ),
  ]),
);

const problems = (name: string, data: unknown): string | undefined => {
  const validate = validators[name] as Validator;
  return validate(data)
    ? undefined
    : ajv.errorsText(validate.errors as never, { separator: "\n  " });
};

// The file each labelled example documents -> the schema that checks it.
const SCHEMA_OF: Record<string, string> = {
  "bitbucket-pipelines.yml": "bitbucket-pipelines",
  "azure-pipelines.yml": "azure-pipelines",
  ".vscode/tasks.json": "vscode-tasks",
};

// Examples validated by running the real tool, in another e2e test, so no schema is needed.
const REAL_TOOL: Record<string, string> = {
  ".github/workflows/ts-only.yml": "e2e/providers/github.test.ts (act)",
  ".gitlab-ci.yml": "e2e/providers/gitlab.test.ts (gitlab-ci-local)",
  ".circleci/config.yml":
    "e2e/providers/images.test.ts (same image, cimg/node:lts)",
  Jenkinsfile: "e2e/providers/images.test.ts (same image; no schema exists)",
  "lefthook.yml": "e2e/hooks/others.test.ts (Lefthook)",
  ".pre-commit-config.yaml": "e2e/hooks/others.test.ts (pre-commit)",
  "package.json":
    "e2e/hooks (lint-staged, simple-git-hooks, scripts) and the CLI",
  "packages/ui/package.json": "e2e/hooks/monorepo.test.ts (npm, pnpm, yarn)",
};

const PAGES = [
  "integrations/ci",
  "integrations/local",
  "guide/getting-started",
  "guide/monorepos",
  "reference/github-action",
];

const CONFIG_LANGS = ["yaml", "yml", "json", "groovy"];
const configs = PAGES.flatMap((page) =>
  examples(page)
    .filter(({ lang }) => CONFIG_LANGS.includes(lang))
    .map((example) => ({ ...example, page })),
);
type Config = Example & { page: string };

const where = ({ page, label, code }: Config): string =>
  [`docs/${page}.md`, label || "(unlabelled)", code].join(" ");

// Unlabelled YAML is a fragment (steps or jobs) of the GitHub workflow that act runs.
const isWorkflowFragment = ({ lang, label, code }: Config): boolean =>
  !label && lang !== "json" && /\b(uses|runs-on|steps|jobs):/.test(code);

test("every documented config example is validated by a schema or a real tool", () => {
  const undecided = configs.filter(
    (config) =>
      !(config.label in SCHEMA_OF) &&
      !(config.label in REAL_TOOL) &&
      !isWorkflowFragment(config),
  );
  assert.deepEqual(
    undecided.map(where),
    [],
    "map these examples to a schema in SCHEMA_OF, or to the real tool that runs them in REAL_TOOL",
  );
});

test("every allow-listed example still exists in the documentation", () => {
  const labels = configs.map(({ label }) => label);
  [...Object.keys(SCHEMA_OF), ...Object.keys(REAL_TOOL)].forEach((label) =>
    assert.ok(labels.includes(label), `${label} is no longer documented`),
  );
});

configs
  .filter(({ label }) => label in SCHEMA_OF)
  .forEach((config) => {
    const schema = SCHEMA_OF[config.label] as string;
    test(`${config.label} (docs/${config.page}.md) is valid for the ${schema} schema`, () => {
      const data =
        config.lang === "json"
          ? JSON.parse(config.code)
          : parseYaml(config.code);
      assert.equal(problems(schema, data), undefined, where(config));
    });
  });

test("negative control: the validators reject broken configs", () => {
  assert.notEqual(
    problems("bitbucket-pipelines", { pipelines: "nope" }),
    undefined,
  );
  assert.notEqual(problems("azure-pipelines", { steps: "nope" }), undefined);
  assert.notEqual(
    problems("vscode-tasks", { version: "2.0.0", tasks: "nope" }),
    undefined,
  );
});
