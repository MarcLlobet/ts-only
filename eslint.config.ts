import eslint from "@eslint/js";
import functional from "eslint-plugin-functional";
import sonarjs from "eslint-plugin-sonarjs";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

export default tseslint.config({
  files: ["src/**/*.ts", "scripts/**/*.ts"],
  ignores: ["node_modules", "dist", "**/*.js"],
  extends: [eslint.configs.recommended, tseslint.configs.recommended, prettier],
  languageOptions: {
    parserOptions: {
      // Type-aware rules (functional/immutable-data) need the TypeScript program.
      projectService: {
        allowDefaultProject: ["scripts/*.ts", "src/*.test.ts"],
      },
    },
  },
  plugins: { sonarjs, functional },
  rules: {
    "@typescript-eslint/no-require-imports": "off",
    // Setting the exit code is the one mutation a CLI has to do.
    "functional/immutable-data": [
      "error",
      { ignoreAccessorPattern: ["process.exitCode"] },
    ],
    "functional/no-let": "error",
    // Keep the code flat: return early instead of nesting.
    "sonarjs/cognitive-complexity": ["error", 8],
    complexity: ["error", 8],
    "max-depth": ["error", 2],
    "max-params": ["error", 4],
    "no-else-return": "error",
    "no-lonely-if": "error",
    "no-nested-ternary": "error",
    "no-negated-condition": "error",
  },
});
