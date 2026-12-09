// Bitbucket Pipelines, Azure Pipelines and Jenkins have no official local
// runner that executes a script (Jenkins' jenkinsfile-runner boots a whole
// controller). Their documented commands are run here inside the image the
// example names, as the user that owns the checkout, the way those agents run
// them. Also checks what the documentation says about the images.
import assert from "node:assert/strict";
import { test } from "node:test";
import { parse as parseYaml } from "yaml";
import {
  asHostUser,
  clean,
  dirty,
  docsExample,
  inImage,
  makeRepo,
  scriptCommands,
  type Files,
} from "./lib.ts";

const timeout = 15 * 60 * 1000;
const repo = (files: Files): string =>
  makeRepo(files, "git@example.com:example/fixture.git");

const bitbucket = docsExample("bitbucket-pipelines.yml");
const [{ image: bitbucketImage = "" } = { image: "" }] = (
  parseYaml(bitbucket) as {
    pipelines: { default: { step: { image: string } }[] };
  }
).pipelines.default.map(({ step }) => step);

const jenkinsfile = docsExample("Jenkinsfile");
const [, jenkinsImage = ""] =
  /docker \{ image '([^']+)' \}/.exec(jenkinsfile) ?? [];
const jenkinsCommands = [...jenkinsfile.matchAll(/\bsh '([^']+)'/g)].map(
  ([, command = ""]) => command,
);

// Azure runs `script` steps on the hosted agent after NodeTool installed Node
// 24.x; node:24 is the nearest container with the same Node and git.
const azureCommands = (
  parseYaml(docsExample("azure-pipelines.yml")) as {
    steps: { script?: string }[];
  }
).steps.flatMap(({ script }) => (script ? [script] : []));

const providers: Record<string, { image: string; commands: string[] }> = {
  "Bitbucket Pipelines": {
    image: bitbucketImage,
    commands: scriptCommands(bitbucket),
  },
  "Azure Pipelines": { image: "node:24", commands: azureCommands },
  Jenkins: { image: jenkinsImage, commands: jenkinsCommands },
};

Object.entries(providers).forEach(([name, { image, commands }]) => {
  const script = commands.join(" && ");

  test(`${name}: the example runs npx ts-only in an image`, () => {
    assert.ok(image, "no image found in the example");
    assert.equal(script, "npx ts-only");
  });

  test(`${name}: a clean repository passes in ${image}`, { timeout }, () => {
    const { status, output } = inImage(
      image,
      repo(clean),
      script,
      asHostUser(),
    );
    assert.equal(status, 0, output);
    assert.match(output, /No JavaScript files found/);
  });

  test(`${name}: JavaScript fails in ${image}`, { timeout }, () => {
    const { status, output } = inImage(
      image,
      repo(dirty),
      script,
      asHostUser(),
    );
    assert.equal(status, 1, output);
    assert.match(output, /1 JavaScript file found/);
    assert.match(output, /src\/legacy\.js/);
  });
});

test("node:24 and cimg/node:lts include git", { timeout }, () => {
  const dir = repo(clean);
  ["node:24", "cimg/node:lts"].forEach((image) => {
    const { status, output } = inImage(
      image,
      dir,
      "git --version",
      asHostUser(),
    );
    assert.equal(status, 0, `${image}: ${output}`);
    assert.match(output, /git version/);
  });
});

["node:24-slim", "node:24-alpine"].forEach((image) =>
  test(`${image} has no git, and ts-only says so`, { timeout }, () => {
    const dir = repo(clean);
    const check = inImage(image, dir, "git --version", asHostUser());
    assert.notEqual(check.status, 0, check.output);
    const { status, output } = inImage(image, dir, "npx ts-only", asHostUser());
    assert.equal(status, 2, output);
    assert.match(output, /ts-only: git is not installed/);
  }),
);

test(
  "dubious ownership: the message, and the documented fix",
  { timeout },
  () => {
    // Root in the container, checkout owned by the CI user on the host.
    const dir = repo(clean);
    const broken = inImage("node:24", dir, "npx ts-only");
    assert.equal(broken.status, 2, broken.output);
    assert.match(
      broken.output,
      /ts-only: git failed: fatal: detected dubious ownership/,
    );
    const fixed = inImage(
      "node:24",
      dir,
      `git config --global --add safe.directory "$PWD" && npx ts-only`,
    );
    assert.equal(fixed.status, 0, fixed.output);
    assert.match(fixed.output, /No JavaScript files found/);
  },
);
