#!/usr/bin/env node
import process from "node:process";
import {
  countLabel,
  findJavaScript,
  findUnusedIgnoreLines,
  init,
} from "./ts-only.ts";
import { report } from "./report.ts";

const initCommand = (): void => {
  const files = init();
  console.info(
    `Created .tsonlyignore with ${countLabel(files.length)}. New JavaScript files will fail from now on.`,
  );
};

const checkCommand = (paths: string[]): void => {
  const { ok, lines } = report(
    findJavaScript(paths),
    findUnusedIgnoreLines(paths),
  );
  lines.forEach((line) => (ok ? console.info(line) : console.error(line)));
  if (!ok) process.exitCode = 1;
};

const args = process.argv.slice(2);

try {
  if (args.includes("--init")) initCommand();
  else checkCommand(args);
} catch (error) {
  console.error(`ts-only: ${(error as Error).message}`);
  process.exitCode = 2;
}
