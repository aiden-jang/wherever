import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import hooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores([
    "**/dist/**",
    "**/build/**",
    "**/.wrangler/**",
    "**/coverage/**",
    "**/test-results/**",
    "**/playwright-report/**",
  ]),
  js.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.recommended],
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["**/*.{mjs,cjs}", "**/*.config.ts", "packages/web/e2e/**/*.ts"],
    languageOptions: { globals: globals.node },
  },
  {
    // Playwright evaluates these callbacks inside the page.
    files: ["packages/web/scripts/capture-ui.cjs"],
    languageOptions: { globals: { window: "readonly", document: "readonly", innerWidth: "readonly" } },
  },
  {
    files: ["packages/web/src/**/*.{ts,tsx}", "analytics/browser.ts"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": hooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
  {
    files: ["packages/worker/{src,test}/**/*.ts", "analytics/worker.ts", "packages/web/public/sw.js"],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    files: ["packages/*/src/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}"],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/await-thenable": "error",
    },
  },
);
