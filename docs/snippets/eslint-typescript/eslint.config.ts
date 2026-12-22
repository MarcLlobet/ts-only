import tseslint from "typescript-eslint";
import tsOnly from "ts-only/eslint";

export default tseslint.config(
  tseslint.configs.recommended,
  tsOnly.configs.recommended,
);
