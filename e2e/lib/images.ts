// For the CI providers with no runner to execute here: their documented commands,
// run in the Docker image their configuration names.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clean,
  committedRepo,
  dirty,
  installPacked,
  run,
  type Files,
  type Result,
} from "./repository.ts";

export const timeout = 15 * 60 * 1000;
export const repo = (files: Files): string =>
  installPacked(committedRepo(files, "git@example.com:example/fixture.git"));

// `docker run` flags that make the container look like a CI agent: the job runs as
// the user who owns the checkout, with a writable HOME for npx.
export const asHostUser = (): string[] => [
  "--user",
  `${process.getuid?.() ?? 0}:${process.getgid?.() ?? 0}`,
  "-e",
  "HOME=/tmp",
];

export const inImage = (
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
export const commandsIn = (node: unknown): string[] => {
  if (Array.isArray(node)) return node.flatMap(commandsIn);
  if (!node || typeof node !== "object") return [];
  return Object.entries(node).flatMap(([key, value]) => {
    if (key === "script" && Array.isArray(value)) return value.map(String);
    if (key === "run" && typeof value === "string") return [value];
    return commandsIn(value);
  });
};

/** The three things the example of a provider has to do, in its image. */
export const testInImage = (image: string, commands: string[]): void => {
  const script = commands.join(" && ");

  test("the example runs npx ts-only in an image", () => {
    assert.ok(image, "no image found in the example");
    assert.equal(script, "npx ts-only");
  });

  test(`a clean repository passes in ${image}`, { timeout }, () => {
    const { status, output } = inImage(image, repo(clean), script, asHostUser());
    assert.equal(status, 0, output);
    assert.match(output, /No JavaScript files found/);
  });

  test(`JavaScript fails in ${image}`, { timeout }, () => {
    const { status, output } = inImage(image, repo(dirty), script, asHostUser());
    assert.equal(status, 1, output);
    assert.match(output, /1 JavaScript file found/);
    assert.match(output, /src\/legacy\.js/);
  });
};
