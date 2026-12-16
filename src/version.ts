import fs from "node:fs";

// The same path works from src/ (tests, the repository) and dist/ (the package).
export const packageVersion = (): string =>
  (
    JSON.parse(
      fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as { version: string }
  ).version;
