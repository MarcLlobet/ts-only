import fs from "node:fs";
import process from "node:process";
import {
  annotation,
  countLabel,
  findJavaScript,
  findUnusedIgnoreLines,
  suggestion,
  unusedLabel,
  unusedMessage,
  type UnusedLine,
} from "./ts-only.ts";

const { GITHUB_OUTPUT, GITHUB_STEP_SUMMARY, INPUT_PATH } = process.env;

const escape = (file: string): string =>
  file.replace(/[%,:]/g, encodeURIComponent);

const javaScriptSection = (files: string[]): string[] =>
  files.length
    ? [
        `🚨 ${countLabel(files.length)} found`,
        "",
        "| File | Fix |",
        "| --- | --- |",
        ...files.map((file) => `| \`${file}\` | ${suggestion(file)} |`),
        "",
      ]
    : [];

const unusedSection = (unused: UnusedLine[]): string[] =>
  unused.length
    ? [
        `🚨 ${unusedLabel(unused.length)}`,
        "",
        "| Line | Fix |",
        "| --- | --- |",
        ...unused.map(
          (item) =>
            `| \`${item.file}:${item.line}\` | ${unusedMessage(item)} |`,
        ),
        "",
      ]
    : [];

const summary = (files: string[], unused: UnusedLine[]): string => {
  const sections = [...javaScriptSection(files), ...unusedSection(unused)];
  return [
    "## ts-only",
    "",
    ...(sections.length ? sections : ["✅ No JavaScript files found", ""]),
  ].join("\n");
};

const report = (files: string[], unused: UnusedLine[]): void => {
  files.forEach((file) =>
    console.log(
      `::error file=${escape(file)},title=JavaScript file::${annotation(file)}`,
    ),
  );
  unused.forEach((item) =>
    console.log(
      `::error file=${escape(item.file)},line=${item.line},title=Unused ignore line::${unusedMessage(item)}`,
    ),
  );
  if (GITHUB_OUTPUT) {
    const outputs = `count=${files.length}
files=${JSON.stringify(files)}
unused=${unused.length}
`;
    fs.appendFileSync(GITHUB_OUTPUT, outputs);
  }
  if (GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(GITHUB_STEP_SUMMARY, summary(files, unused));
  }
};

try {
  const paths = (INPUT_PATH ?? "")
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
  const files = findJavaScript(paths);
  const unused = findUnusedIgnoreLines(paths);
  report(files, unused);
  if (files.length || unused.length) process.exitCode = 1;
} catch (error) {
  console.log(`::error title=ts-only::${(error as Error).message}`);
  process.exitCode = 1;
}
