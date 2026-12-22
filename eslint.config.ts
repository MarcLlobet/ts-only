import eslint from "@eslint/js";
import functional from "eslint-plugin-functional";
import sonarjs from "eslint-plugin-sonarjs";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

export default tseslint.config(
  // What the build writes is not source: its comments name rules this config may not load.
  { ignores: ["dist/**", "_site/**"] },
  {
    files: ["src/**/*.ts", "scripts/**/*.ts", "site/**/*.ts", "e2e/**/*.ts"],
    ignores: ["node_modules", "dist", "**/*.js"],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      prettier,
    ],
    languageOptions: {
      parserOptions: {
        // Type-aware rules (functional/immutable-data) need the TypeScript program.
        projectService: {
          allowDefaultProject: [
            "scripts/*.ts",
            "src/*.test.ts",
            "site/*.ts",
            "e2e/*.ts",
            "e2e/*/*.ts",
          ],
          maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 60,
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
      // Prefer array methods over loops: map/filter/flatMap/forEach.
      "functional/no-loop-statements": "error",
      // Prefer destructuring over reading by position (`const [a, ...rest] = list`).
      "prefer-destructuring": ["error", { array: true, object: true }],
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[computed=true][property.raw=/^\\d+$/]",
          message:
            "Don't index by a magic number: destructure instead, e.g. `const [first, ...rest] = list`.",
        },
        {
          selector: "TemplateElement[value.raw=/\\\\n/]",
          message:
            "Write a real line break inside the template literal instead of an escaped \\n.",
        },
        {
          selector: "Literal:not([regex])[raw=/\\\\n.*\\\\n/]", // regex literals may need \\n
          message:
            "Several escaped \\n in one string: use a template literal with real line breaks, or join an array of lines.",
        },
      ],
      "no-else-return": "error",
      "no-lonely-if": "error",
      "no-nested-ternary": "error",
      "no-negated-condition": "error",
    },
  },
  {
    // Setting textContent, hidden or a click handler is what DOM code is.
    // The logic worth keeping immutable lives in site/demo.ts.
    files: ["site/main.ts", "site/docs.ts", "site/docs-build.ts"],
    rules: { "functional/immutable-data": "off" },
  },
);
