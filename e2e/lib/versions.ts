// The versions of third-party tools that the tests install, from each
// e2e/<id>/versions.json. Renovate updates them there (renovate.json).
//
//   node e2e/lib/versions.ts <name>   prints one, for a setup.sh
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

export type Version = { datasource: string; name: string; version: string };

const E2E = path.resolve(import.meta.dirname, "..");

/** The versions that one integration's tests install. */
export const versionsIn = (id: string): Version[] => {
  const file = path.join(E2E, id, "versions.json");
  return fs.existsSync(file)
    ? (JSON.parse(fs.readFileSync(file, "utf8")) as Version[])
    : [];
};

export const versionOf = (name: string): string => {
  const found = fs
    .readdirSync(E2E)
    .flatMap(versionsIn)
    .find((item) => item.name === name);
  if (!found) throw new Error(`${name} is in no e2e/<id>/versions.json`);
  return found.version;
};

// Run as a script, not imported by a test.
const [, script, name = ""] = process.argv;
if (script && import.meta.url === pathToFileURL(script).href)
  console.info(versionOf(name));
