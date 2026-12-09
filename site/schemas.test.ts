// Every configuration example in the documentation is validated against the official
// SchemaStore (or vendor) JSON schema of the tool it configures. The schemas are
// vendored in site/schemas (refresh them with `pnpm run schemas:update`), so this runs
// offline. The examples are read from the markdown, never copied here.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import AjvDraft7 from "ajv";
import Ajv2020 from "ajv/dist/2020.js";
import addFormatsModule from "ajv-formats";
import { parse as parseYaml } from "yaml";
import { SCHEMAS } from "../scripts/update-schemas.ts";

type Validator = {
  (data: unknown): boolean | Promise<unknown>;
  errors?: unknown;
};
type AjvLike = {
  addSchema: (schema: object, key?: string) => unknown;
  compile: (schema: object) => Validator;
  errorsText: (errors: never, options?: { separator?: string }) => string;
};
type Schema = { $schema?: string; $id?: string };

// Both packages are CommonJS: their class is the default export under NodeNext typing.
const Draft7 = (AjvDraft7 as unknown as { default: new (o: object) => AjvLike })
  .default;
const Draft2020 = (
  Ajv2020 as unknown as { default: new (o: object) => AjvLike }
).default;
const addFormats = (
  addFormatsModule as unknown as { default: (ajv: AjvLike) => unknown }
).default;

const load = (name: string): Schema =>
  JSON.parse(fs.readFileSync(`site/schemas/${name}.json`, "utf8")) as Schema;

// Schemas the others point to with $ref, registered under the URL they are fetched from.
// Every other vendored schema is one of those.
const VALIDATING = [
  "github-workflow",
  "gitlab-ci",
  "circleci",
  "bitbucket-pipelines",
  "azure-pipelines",
  "lefthook",
  "pre-commit-config",
  "package-json",
  "lint-staged",
  "vscode-tasks",
];
const REFERENCED = Object.keys(SCHEMAS).filter(
  (name) => !VALIDATING.includes(name),
);

const createAjv = (draft2020: boolean): AjvLike => {
  const ajv = new (draft2020 ? Draft2020 : Draft7)({
    strict: false,
    allowUnionTypes: true,
    allErrors: true,
    unicodeRegExp: false, // some SchemaStore patterns are not valid in unicode mode
  });
  addFormats(ajv);
  // The referenced schemas are draft-07, which the 2020-12 validator cannot take.
  REFERENCED.filter(() => !draft2020).forEach((name) =>
    ajv.addSchema(load(name), SCHEMAS[name]),
  );
  return ajv;
};

const ajvs = { draft7: createAjv(false), draft2020: createAjv(true) };

const compile = (name: string): Validator => {
  const schema = load(name);
  const ajv = schema.$schema?.includes("2020-12")
    ? ajvs.draft2020
    : ajvs.draft7;
  return ajv.compile(schema);
};

const validators = Object.fromEntries(
  VALIDATING.map((name) => [name, compile(name)]),
);

const problems = (name: string, data: unknown): string | undefined => {
  const validate = validators[name] as Validator;
  return validate(data)
    ? undefined
    : ajvs.draft7.errorsText(validate.errors as never, { separator: "\n  " });
};

type Example = { page: string; lang: string; label: string; code: string };

const PAGES = [
  "integrations/ci",
  "integrations/local",
  "guide/adopting",
  "guide/getting-started",
  "guide/ignoring",
  "guide/introduction",
  "guide/monorepos",
  "guide/troubleshooting",
];

const examples: Example[] = PAGES.flatMap((page) =>
  [
    ...fs
      .readFileSync(`docs/${page}.md`, "utf8")
      .matchAll(/^```(\S*)(?: \[([^\]]+)\])?\n([\s\S]*?)\n```$/gm),
  ].map(([, lang = "", label = "", code = ""]) => ({
    page,
    lang,
    label,
    code,
  })),
);

const CONFIG_LANGS = ["yaml", "yml", "json", "groovy"];
const configs = examples.filter(({ lang }) => CONFIG_LANGS.includes(lang));

const data = ({ lang, code }: Example): unknown =>
  lang === "json" ? JSON.parse(code) : parseYaml(code);

// The file each labelled example documents -> the schema that describes it.
const SCHEMA_OF: Record<string, string> = {
  ".github/workflows/ts-only.yml": "github-workflow",
  ".gitlab-ci.yml": "gitlab-ci",
  ".circleci/config.yml": "circleci",
  "bitbucket-pipelines.yml": "bitbucket-pipelines",
  "azure-pipelines.yml": "azure-pipelines",
  "lefthook.yml": "lefthook",
  ".pre-commit-config.yaml": "pre-commit-config",
  ".vscode/tasks.json": "vscode-tasks",
  "package.json": "package-json",
  "packages/ui/package.json": "package-json",
};

// Documented examples no schema can check, and why.
const NOT_VALIDATABLE: Record<string, string> = {
  Jenkinsfile:
    "a Groovy program (declarative pipeline): there is no JSON schema for it",
};

// The part of a package.json example that a second, tool specific schema describes.
const SECTION_SCHEMAS: Record<string, string> = {
  "lint-staged": "lint-staged",
};

// package.json sections no schema describes: the package.json schema only proves the
// file is valid, so the section itself is not checked.
const UNCHECKED_SECTIONS: Record<string, string> = {
  "simple-git-hooks":
    "SchemaStore has no schema for simple-git-hooks (it is not in the catalog)",
};

// Unlabelled snippets of a GitHub workflow: steps, or jobs, to drop into one.
const asWorkflow = (value: unknown): unknown =>
  Array.isArray(value)
    ? {
        on: "push",
        jobs: { job: { "runs-on": "ubuntu-latest", steps: value } },
      }
    : { on: "push", ...(value as object) };

const isWorkflowFragment = (value: unknown): boolean =>
  Array.isArray(value) ||
  (typeof value === "object" && value !== null && "jobs" in value);

const where = ({ page, label, code }: Example): string =>
  [`docs/${page}.md`, label || "(unlabelled)", code].join(" ");

const labelled = configs.filter(({ label }) => label);
const unlabelled = configs.filter(({ label }) => !label);

test("the schemas are vendored and every compiled one is used", () => {
  const used = new Set(Object.values(SCHEMA_OF));
  Object.keys(validators).forEach((name) => {
    assert.ok(
      used.has(name) || Object.values(SECTION_SCHEMAS).includes(name),
      `schema ${name} validates nothing in the documentation`,
    );
  });
});

test("every documented config example has a schema decision", () => {
  const decided = [...Object.keys(SCHEMA_OF), ...Object.keys(NOT_VALIDATABLE)];
  const undecided = labelled.filter(({ label }) => !decided.includes(label));
  assert.deepEqual(
    undecided.map(where),
    [],
    "map these examples to a schema in SCHEMA_OF, or explain in NOT_VALIDATABLE why none fits",
  );
  const unplaced = unlabelled.filter(({ lang, code }) => {
    return !(
      lang !== "groovy" &&
      (() => {
        try {
          return isWorkflowFragment(data({ lang, code } as Example));
        } catch {
          return false;
        }
      })()
    );
  });
  assert.deepEqual(
    unplaced.map(where),
    [],
    "give these examples a file label so they can be checked, or make them valid workflow fragments",
  );
});

test("every allow-listed example still exists in the documentation", () => {
  const labels = labelled.map(({ label }) => label);
  Object.keys(NOT_VALIDATABLE).forEach((label) =>
    assert.ok(labels.includes(label), `${label} is no longer documented`),
  );
});

test("the examples that no schema can check are listed explicitly", () => {
  assert.deepEqual(Object.keys(NOT_VALIDATABLE), ["Jenkinsfile"]);
  assert.ok(Object.keys(UNCHECKED_SECTIONS).includes("simple-git-hooks"));
});

labelled
  .filter(({ label }) => label in SCHEMA_OF)
  .forEach((example) => {
    const schema = SCHEMA_OF[example.label] as string;
    test(`${example.label} (docs/${example.page}.md) is valid for the ${schema} schema`, () => {
      const parsed = data(example);
      const errors = problems(schema, parsed);
      assert.equal(
        errors,
        undefined,
        `${where(example)} is invalid for ${schema}:
  ${errors}`,
      );
      Object.entries(SECTION_SCHEMAS)
        .filter(([section]) => Object.hasOwn(parsed as object, section))
        .forEach(([section, sectionSchema]) => {
          const sectionErrors = problems(
            sectionSchema,
            (parsed as Record<string, unknown>)[section],
          );
          assert.equal(
            sectionErrors,
            undefined,
            `${where(example)}: "${section}" is invalid for ${sectionSchema}:
  ${sectionErrors}`,
          );
        });
    });
  });

const firstLine = (code: string): string => {
  const [first = ""] = code.split(/\r?\n/);
  return first;
};

unlabelled.forEach((example) => {
  test(`the workflow fragment in docs/${example.page}.md is valid for the github-workflow schema: ${firstLine(example.code)}`, () => {
    const errors = problems("github-workflow", asWorkflow(data(example)));
    assert.equal(
      errors,
      undefined,
      `${where(example)} is invalid inside a workflow:
  ${errors}`,
    );
  });
});

test("at least one example per schema was found", () => {
  const used = labelled.map(({ label }) => SCHEMA_OF[label]);
  Object.values(SCHEMA_OF).forEach((schema) =>
    assert.ok(used.includes(schema), `no documented example uses ${schema}`),
  );
});

test("negative control: the validator rejects broken configs", () => {
  const [workflow] = labelled
    .filter(({ label }) => label === ".github/workflows/ts-only.yml")
    .map(data) as { jobs: Record<string, Record<string, unknown>> }[];
  const brokenJob = Object.fromEntries(
    Object.entries(
      (workflow as { jobs: Record<string, Record<string, unknown>> }).jobs[
        "ts-only"
      ] as Record<string, unknown>,
    ).filter(([key]) => key !== "runs-on"),
  );
  assert.equal(problems("github-workflow", workflow), undefined);
  assert.notEqual(
    problems("github-workflow", {
      ...workflow,
      jobs: { "ts-only": brokenJob },
    }),
    undefined,
    "a job without runs-on must fail",
  );
  assert.notEqual(
    problems("github-workflow", { on: "push", jobs: "nope" }),
    undefined,
  );
  assert.notEqual(
    problems("gitlab-ci", { "ts-only": { script: ["npx ts-only"], image: 5 } }),
    undefined,
    "a GitLab image must not be a number",
  );
  assert.notEqual(
    problems("package-json", { scripts: { check: 42 } }),
    undefined,
    "a package.json script must be a string",
  );
  assert.notEqual(
    problems("pre-commit-config", { repos: "not a list" }),
    undefined,
  );
  assert.notEqual(
    problems("lefthook", { "pre-commit": { commands: { x: { run: 1 } } } }),
    undefined,
    "a lefthook command must be a string",
  );
  assert.notEqual(
    problems("vscode-tasks", { version: "2.0.0", tasks: "nope" }),
    undefined,
  );
  assert.notEqual(problems("azure-pipelines", { steps: "nope" }), undefined);
  assert.notEqual(problems("lint-staged", { "*.js": 42 }), undefined);
  assert.notEqual(
    problems("bitbucket-pipelines", { pipelines: "nope" }),
    undefined,
  );
  assert.notEqual(problems("circleci", { jobs: "nope" }), undefined);
});
