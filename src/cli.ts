#!/usr/bin/env node
import process from "node:process";
import { findJavaScript, init, suggestion } from "./ts-only.ts";

const args = process.argv.slice(2);
const wantsInit = args.includes("--init");
const paths = args.filter((arg) => arg !== "--init");
const plural = (count: number) =>
  `${count} JavaScript file${count === 1 ? "" : "s"}`;

try {
  if (wantsInit) {
    const files = init();
    console.info(
      `Created .tsonlyignore with ${plural(files.length)}. New JavaScript files will fail from now on.`,
    );
  } else {
    const files = findJavaScript(paths.length ? paths : ".");
    if (files.length) {
      console.error(`🚨 ${plural(files.length)} found:`);
      files.forEach((file) => console.error(`  ${file}: ${suggestion(file)}`));
      process.exitCode = 1;
    } else {
      console.info("✅ No JavaScript files found.");
    }
  }
} catch (error) {
  console.error(`ts-only: ${(error as Error).message}`);
  process.exitCode = 2;
}
