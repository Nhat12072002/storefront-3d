import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated or third-party files:
    "src/generated/**",
    "public/**",
    "playwright-report/**",
    "test-results/**",
    // Git-ignored runtime an editor extension writes into the checkout.
    ".github/modernize/**",
  ]),
]);

export default eslintConfig;
