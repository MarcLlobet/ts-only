// There is no official local runner: the commands run in an image, and the
// configuration is validated against the vendor's schema.
import { parse as parseYaml } from "yaml";
import { testInImage } from "../lib/images.ts";
import { snippet } from "../lib/repository.ts";
import { testSchema } from "../lib/schema.ts";

const config = parseYaml(snippet("azure")) as { steps: { script?: string }[] };

// Azure runs `script` steps on the hosted agent after NodeTool installed Node
// 24.x; node:24 is the nearest container with the same Node and git.
testInImage(
  "node:24",
  config.steps.flatMap(({ script }) => (script ? [script] : [])),
);
testSchema("azure", config, { steps: "nope" });
