// What the documentation says about the images, whichever provider uses them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { asHostUser, inImage, repo, timeout } from "../lib/images.ts";
import { clean } from "../lib/repository.ts";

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
