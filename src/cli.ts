#!/usr/bin/env node
import process from "node:process";
import { countLabel, findJavaScript, init, suggestion } from "./ts-only.ts";

const initCommand = (): void => {
  const files = init();
  console.info(
    `Created .tsonlyignore with ${countLabel(files.length)}. New JavaScript files will fail from now on.`,
  );
};

const checkCommand = (paths: string[]): void => {
  const files = findJavaScript(paths);
  if (!files.length) return console.info("✅ No JavaScript files found.");

  console.error(`🚨 ${countLabel(files.length)} found:`);
  files.forEach((file) => console.error(`  ${file}: ${suggestion(file)}`));
  process.exitCode = 1;
};

const args = process.argv.slice(2);

try {
  if (args.includes("--init")) initCommand();
  else checkCommand(args);
} catch (error) {
  console.error(`ts-only: ${(error as Error).message}`);
  process.exitCode = 2;
}
