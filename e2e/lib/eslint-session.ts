// ESLint as an editor runs it: one process that stays alive while files change.
// The unit tests of the plugin (src/eslint.test.ts) start it in a project and
// give it steps, as JSON:
//
//   node e2e/lib/eslint-session.ts '["lint", {"wait": 1100}, "lint"]'
//
// A step is "lint" (list what ESLint reports in the folder, as `file: message`),
// {"wait": ms} or {"write": [file, content]}. It prints one list per "lint".
import fs from "node:fs";
import process from "node:process";
import { ESLint } from "eslint";
import tsOnly from "../../src/eslint.ts";

export type Step = "lint" | { wait: number } | { write: [string, string] };

const eslint = new ESLint({
  cwd: process.cwd(),
  overrideConfigFile: true,
  overrideConfig: tsOnly.configs.recommended,
});

const lint = async (): Promise<string[]> =>
  (await eslint.lintFiles(["."]))
    .filter((result) => result.messages.length > 0)
    .map((result) => {
      const file = result.filePath.slice(process.cwd().length + 1);
      return `${file}: ${result.messages.map((m) => m.message).join("; ")}`;
    })
    .sort();

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const run = async (steps: Step[]): Promise<string[][]> =>
  steps.reduce<Promise<string[][]>>(async (done, step) => {
    const reported = await done;
    if (step === "lint") return [...reported, await lint()];
    if ("wait" in step) await wait(step.wait);
    else fs.writeFileSync(...step.write);
    return reported;
  }, Promise.resolve([]));

const steps = JSON.parse(process.argv.slice(2).join("")) as Step[];
console.log(JSON.stringify(await run(steps)));
