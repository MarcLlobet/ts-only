import eslint from "@eslint/js";
import sonarjs from "eslint-plugin-sonarjs";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

export default tseslint.config({
  files: ["src/**/*.ts", "scripts/**/*.ts"],
  ignores: ["node_modules", "dist", "**/*.js"],
  extends: [eslint.configs.recommended, tseslint.configs.recommended, prettier],
  plugins: { sonarjs },
  rules: {
    "@typescript-eslint/no-require-imports": "off",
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
