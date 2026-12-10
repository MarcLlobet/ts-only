// Documented configuration is checked by a real tool wherever one exists.
// Bitbucket Pipelines, Azure Pipelines and the VS Code tasks file have no
// runner to execute, so their snippets are validated against the vendor's
// JSON schema instead (vendored, so offline; refresh with `pnpm run schemas:update`).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import Ajv from "ajv";
import { parse as parseYaml } from "yaml";
import { TOOLS } from "../../site/tools.ts";
import { readSnippet } from "../lib.ts";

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

// The tools that have a schema and no runner to execute them (see site/tools.ts).
const validated = TOOLS.flatMap(({ id, snippet, check }) =>
  snippet && check?.schema
    ? [{ id, schema: check.schema, ...readSnippet(snippet) }]
    : [],
);

test("[shared] some tools are validated by a schema", () => {
  assert.deepEqual(
    validated.map(({ schema }) => schema).sort(),
    Object.keys(validators).sort(),
  );
});

validated.forEach(({ id, schema, file, code }) =>
  test(`[${id}] ${file} is valid for the ${schema} schema`, () => {
    const data = file.endsWith(".json") ? JSON.parse(code) : parseYaml(code);
    assert.equal(problems(schema, data), undefined, file);
  }),
);

test("[shared] negative control: the validators reject broken configs", () => {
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
