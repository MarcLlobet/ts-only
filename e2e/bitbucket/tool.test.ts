// There is no official local runner: the commands run in the image, and the
// configuration is validated against the vendor's schema.
import { parse as parseYaml } from "yaml";
import { commandsIn, testInImage } from "../lib/images.ts";
import { snippet } from "../lib/repository.ts";
import { testSchema } from "../lib/schema.ts";

const config = parseYaml(snippet("bitbucket")) as {
  pipelines: { default: [{ step: { image: string } }] };
};
const [{ step }] = config.pipelines.default;

testInImage(step.image, commandsIn(config));
testSchema("bitbucket", config, { pipelines: "nope" });
