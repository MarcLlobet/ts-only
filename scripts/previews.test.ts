import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hideFromSearch,
  previews,
  type Artifact,
  type Pull,
} from "./previews.ts";

const REPO = 1;
const FORK = 2;

const pull = (number: number, ref: string, repo: number | null = REPO): Pull => ({
  number,
  head: { ref, sha: `sha-${number}`, repo: repo === null ? null : { id: repo } },
  base: { repo: { id: REPO } },
});

const artifact = (
  id: number,
  branch: string,
  { day = 1, repo = REPO, expired = false } = {},
): Artifact => ({
  expired,
  created_at: `2026-12-0${day}T10:00:00Z`,
  workflow_run: { id, head_branch: branch, head_repository_id: repo },
});

test("each pull request gets its newest preview", () => {
  assert.deepEqual(
    previews(
      [pull(7, "docs"), pull(8, "other"), pull(9, "no-docs")],
      [
        artifact(70, "docs"),
        artifact(71, "docs", { day: 3 }),
        artifact(72, "docs", { day: 2 }),
        artifact(80, "other"),
      ],
    ),
    [
      { number: 7, sha: "sha-7", run: 71 },
      { number: 8, sha: "sha-8", run: 80 },
    ],
  );
});

test("a closed pull request and an expired preview are left out", () => {
  assert.deepEqual(previews([], [artifact(70, "docs")]), []);
  assert.deepEqual(
    previews([pull(7, "docs")], [artifact(70, "docs", { expired: true })]),
    [],
  );
});

test("a fork can't publish on the website, not even from a branch with the same name", () => {
  const artifacts = [artifact(70, "docs", { repo: FORK })];
  assert.deepEqual(previews([pull(7, "docs", FORK)], artifacts), []);
  assert.deepEqual(previews([pull(7, "docs", null)], artifacts), []);
  assert.deepEqual(previews([pull(7, "docs")], artifacts), []);
});

test("search engines don't list a preview", () => {
  assert.equal(
    hideFromSearch("<html><head><title>x</title></head></html>"),
    '<html><head><meta name="robots" content="noindex" /><title>x</title></head></html>',
  );
});
