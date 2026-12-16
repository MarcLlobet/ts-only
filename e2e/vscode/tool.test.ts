// An editor task: there is nothing to run here, so it is validated against the schema.
import { json, snippet } from "../lib/repository.ts";
import { testSchema } from "../lib/schema.ts";

testSchema("vscode", json(snippet("vscode")), {
  version: "2.0.0",
  tasks: "nope",
});
