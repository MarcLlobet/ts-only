// No schema exists for a Jenkinsfile, so its commands run in the image.
import { testInImage } from "../lib/images.ts";
import { snippet } from "../lib/repository.ts";

const jenkinsfile = snippet("jenkins");
const [, image = ""] = /docker \{ image '([^']+)' \}/.exec(jenkinsfile) ?? [];
const commands = [...jenkinsfile.matchAll(/\bsh '([^']+)'/g)].map(
  ([, command = ""]) => command,
);

testInImage(image, commands);
