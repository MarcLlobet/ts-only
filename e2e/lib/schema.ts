// A documented configuration, validated against the vendor's JSON schema. It is
// in e2e/<id>/schema.json, so the test is offline; `pnpm run schemas:update` refreshes it.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import Ajv from "ajv";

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

/** The example is valid, and the schema is not one that accepts anything. */
export const testSchema = (id: string, example: unknown, broken: unknown): void => {
  const file = new URL(`../${id}/schema.json`, import.meta.url);
  const validate = ajv.compile(
    JSON.parse(fs.readFileSync(file, "utf8")) as object,
  );
  test("the example is valid for the vendor's schema", () => {
    assert.ok(
      validate(example),
      ajv.errorsText(validate.errors as never, { separator: "; " }),
    );
  });
  test("the schema rejects a broken configuration", () => {
    assert.equal(validate(broken), false);
  });
};
