// Bitbucket Pipelines, Azure Pipelines, Jenkins and CircleCI have no local runner
// worth running in CI (Jenkins' jenkinsfile-runner boots a whole controller;
// `circleci local execute` is gone from the current CLI). Their documented
// commands are run here inside the image the example names, as the user that
// owns the checkout, the way those agents run them. Also checks what the
// documentation says about the images.
import assert from "node:assert/strict";
import { test } from "node:test";
import { parse as parseYaml } from "yaml";
import {
  clean,
  committedRepo,
  dirty,
  installPacked,
  run,
  snippet,
  type Files,
  type Result,
} from "../lib.ts";

const timeout = 15 * 60 * 1000;
const repo = (files: Files): string =>
  installPacked(committedRepo(files, "git@example.com:example/fixture.git"));

// `docker run` flags that make the container look like a CI agent: the job runs as
// the user who owns the checkout, with a writable HOME for npx.
const asHostUser = (): string[] => [
  "--user",
  `${process.getuid?.() ?? 0}:${process.getgid?.() ?? 0}`,
  "-e",
  "HOME=/tmp",
];

const inImage = (
  image: string,
  dir: string,
  script: string,
  flags: string[] = [],
): Result =>
  run("docker", [
    "run",
    "--rm",
    "-v",
    `${dir}:/work`,
    "-w",
    "/work",
    ...flags,
    image,
    "sh",
    "-c",
    script,
  ]);

// Every command of a YAML pipeline: Bitbucket's `script:` lists and CircleCI's `run:` steps.
const commandsIn = (node: unknown): string[] => {
  if (Array.isArray(node)) return node.flatMap(commandsIn);
  if (!node || typeof node !== "object") return [];
  return Object.entries(node).flatMap(([key, value]) => {
    if (key === "script" && Array.isArray(value)) return value.map(String);
    if (key === "run" && typeof value === "string") return [value];
    return commandsIn(value);
  });
};

const bitbucket = snippet("bitbucket");
const [{ image: bitbucketImage = "" } = { image: "" }] = (
  parseYaml(bitbucket) as {
    pipelines: { default: { step: { image: string } }[] };
  }
).pipelines.default.map(({ step }) => step);

const circleci = snippet("circleci");
const [, circleciImage = ""] = /image: (\S+)/.exec(circleci) ?? [];

const jenkinsfile = snippet("jenkins");
const [, jenkinsImage = ""] =
  /docker \{ image '([^']+)' \}/.exec(jenkinsfile) ?? [];
const jenkinsCommands = [...jenkinsfile.matchAll(/\bsh '([^']+)'/g)].map(
  ([, command = ""]) => command,
);

// Azure runs `script` steps on the hosted agent after NodeTool installed Node
// 24.x; node:24 is the nearest container with the same Node and git.
const azureCommands = (
  parseYaml(snippet("azure")) as {
    steps: { script?: string }[];
  }
).steps.flatMap(({ script }) => (script ? [script] : []));

// Keyed by the tool's id in site/tools.ts, which prefixes each test's name.
const providers: Record<string, { image: string; commands: string[] }> = {
  bitbucket: {
    image: bitbucketImage,
    commands: commandsIn(parseYaml(bitbucket)),
  },
  circleci: {
    image: circleciImage,
    commands: commandsIn(parseYaml(circleci)),
  },
  azure: { image: "node:24", commands: azureCommands },
  jenkins: { image: jenkinsImage, commands: jenkinsCommands },
};

Object.entries(providers).forEach(([id, { image, commands }]) => {
  const name = `[${id}]`;
  const script = commands.join(" && ");

  test(`${name} the example runs npx ts-only in an image`, () => {
    assert.ok(image, "no image found in the example");
    assert.equal(script, "npx ts-only");
  });

  test(`${name} a clean repository passes in ${image}`, { timeout }, () => {
    const { status, output } = inImage(
      image,
      repo(clean),
      script,
      asHostUser(),
    );
    assert.equal(status, 0, output);
    assert.match(output, /No JavaScript files found/);
  });

  test(`${name} JavaScript fails in ${image}`, { timeout }, () => {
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

test("[shared] node:24 and cimg/node:lts include git", { timeout }, () => {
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
  test(`[shared] ${image} has no git, and ts-only says so`, { timeout }, () => {
    const dir = repo(clean);
    const check = inImage(image, dir, "git --version", asHostUser());
    assert.notEqual(check.status, 0, check.output);
    const { status, output } = inImage(image, dir, "npx ts-only", asHostUser());
    assert.equal(status, 2, output);
    assert.match(output, /ts-only: git is not installed/);
  }),
);

test(
  "[shared] dubious ownership: the message, and the documented fix",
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
