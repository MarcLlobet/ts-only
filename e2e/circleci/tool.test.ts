// The current CircleCI CLI can't run a job locally, so its commands run in the image.
import { parse as parseYaml } from "yaml";
import { commandsIn, testInImage } from "../lib/images.ts";
import { snippet } from "../lib/repository.ts";

const config = snippet("circleci");
const [, image = ""] = /image: (\S+)/.exec(config) ?? [];

testInImage(image, commandsIn(parseYaml(config)));
