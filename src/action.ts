import fs from "node:fs";
import process from "node:process";
import { countLabel, findJavaScript, suggestion } from "./ts-only.ts";

const { GITHUB_OUTPUT, GITHUB_STEP_SUMMARY, INPUT_PATH } = process.env;

const escape = (file: string): string =>
  file.replace(/[%,:]/g, encodeURIComponent);

const summary = (files: string[]): string => {
  if (!files.length) return "## ts-only\n\n✅ No JavaScript files found\n";
  const rows = files.map((file) => `| \`${file}\` | ${suggestion(file)} |`);
  return `## ts-only\n\n🚨 ${countLabel(files.length)} found\n\n| File | Fix |\n| --- | --- |\n${rows.join("\n")}\n`;
};

const report = (files: string[]): void => {
  for (const file of files) {
    console.log(
      `::error file=${escape(file)},title=JavaScript file::${file} is JavaScript. ${suggestion(file)}`,
    );
  }
  if (GITHUB_OUTPUT) {
    const outputs = `count=${files.length}\nfiles=${JSON.stringify(files)}\n`;
    fs.appendFileSync(GITHUB_OUTPUT, outputs);
  }
  if (GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(GITHUB_STEP_SUMMARY, summary(files));
  }
};

try {
  const paths = (INPUT_PATH ?? "")
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
  const files = findJavaScript(paths);
  report(files);
  if (files.length) process.exitCode = 1;
} catch (error) {
  console.log(`::error title=ts-only::${(error as Error).message}`);
  process.exitCode = 1;
}
