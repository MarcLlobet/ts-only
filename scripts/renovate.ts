// renovate.json, generated from the integrations in site/tools.ts:
//
//   pnpm run renovate:update
//
// Renovate watches only the integrations: the versions pinned in site/tools.ts
// and the Docker images in docs/snippets. Every update is labelled
// `integration:<id>` for each integration it touches, which makes the E2E
// workflow run only those. Dependabot keeps the project's own dependencies.
// A test fails when renovate.json and this differ.
import fs from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { INTEGRATIONS, TOOLS } from "../site/tools.ts";

export const RENOVATE_FILE = "renovate.json";

/** How an image is named in a snippet: `image: node:24` (YAML) or `image 'node:24'` (a Jenkinsfile). */
export const IMAGE_PATTERNS = [
  "image:\\s*[\"']?(?<depName>[\\w./-]+):(?<currentValue>[\\w.-]+)",
  "image '(?<depName>[\\w./-]+):(?<currentValue>[\\w.-]+)'",
];

/** The Docker images a snippet names, as `name:tag`. */
export const imagesIn = (code: string): string[] =>
  IMAGE_PATTERNS.flatMap((pattern) =>
    [...code.matchAll(new RegExp(pattern, "g"))].map(
      ({ groups: { depName = "", currentValue = "" } = {} }) => `${depName}:${currentValue}`,
    ),
  );

type Rule = {
  description: string;
  matchFileNames: string[];
  matchDepNames?: string[];
  addLabels: string[];
};

const label = (id: string): string => `integration:${id}`;

const pinRules = (): Rule[] =>
  INTEGRATIONS.flatMap(({ id, name, check: { pins = [] } }) =>
    pins.length
      ? [
          {
            description: `${name}: the versions its test installs`,
            matchFileNames: ["site/tools.ts"],
            matchDepNames: pins.map((pin) => pin.name),
            addLabels: [label(id)],
          },
        ]
      : [],
  );

const snippetRules = (): Rule[] =>
  TOOLS.flatMap(({ id, name, snippet, check }) =>
    snippet && check
      ? [
          {
            description: `${name}: the images its documented configuration names`,
            matchFileNames: [`docs/snippets/${snippet}/**`],
            addLabels: [label(id)],
          },
        ]
      : [],
  );

export const renovateConfig = (): Record<string, unknown> => ({
  $schema: "https://docs.renovatebot.com/renovate-schema.json",
  description:
    "Generated from site/tools.ts by `pnpm run renovate:update`. Watches the integrations ts-only documents; Dependabot handles the rest.",
  enabledManagers: ["custom.regex"],
  // pr-title.yml wants a release prefix; an integration update releases nothing.
  commitMessagePrefix: "skip:",
  customManagers: [
    {
      customType: "regex",
      description: "The versions the integration tests install (site/tools.ts)",
      managerFilePatterns: ["/^site/tools\\.ts$/"],
      matchStrings: [
        'datasource: "(?<datasource>[^"]+)",\\s*name: "(?<depName>[^"]+)",\\s*version: "(?<currentValue>[^"]+)"',
      ],
    },
    {
      customType: "regex",
      description: "The Docker images the documented configurations name (docs/snippets)",
      managerFilePatterns: ["/^docs/snippets/.+$/"],
      matchStrings: IMAGE_PATTERNS,
      datasourceTemplate: "docker",
    },
  ],
  packageRules: [...pinRules(), ...snippetRules()],
});

export const renovateJson = (): string =>
  [JSON.stringify(renovateConfig(), null, 2), ""].join("\n");

// Run as a script, not imported by a test.
const [, script] = process.argv;
if (script && import.meta.url === pathToFileURL(script).href) {
  fs.writeFileSync(RENOVATE_FILE, renovateJson());
  console.info(`Wrote ${RENOVATE_FILE}`);
}
