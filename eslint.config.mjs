import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * Modules the texture worker loads (src/components/three/materials/texture-worker.ts). A worker
 * has no DOM, and pulling three.js, React or the texture cache into it would bloat its chunk or
 * break it outright, so these import only each other, by relative path.
 */
const WORKER_SAFE_MODULES = [
  "src/components/three/materials/headphone-stand-textures.ts",
  "src/components/three/materials/noise.ts",
  "src/components/three/materials/portable-speaker-textures.ts",
  "src/components/three/materials/procedural-textures.ts",
  "src/components/three/materials/soundbar-textures.ts",
  "src/components/three/materials/texture-fields.ts",
  "src/components/three/materials/texture-protocol.ts",
  "src/components/three/materials/texture-recipe.ts",
  "src/components/three/materials/texture-registry.ts",
  "src/components/three/materials/texture-worker.ts",
  "src/components/three/materials/turntable-textures.ts",
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: WORKER_SAFE_MODULES,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { regex: "^three(/|$)", message: "Worker-safe module: three.js must not reach the texture worker." },
            { regex: "^@react-three/", message: "Worker-safe module: React Three Fiber must not reach the texture worker." },
            { regex: "^react(-dom)?(/|$)", message: "Worker-safe module: React must not reach the texture worker." },
            { regex: "(^|/)texture-cache(\\.ts)?$", message: "Worker-safe module: the texture cache needs three.js; import texture-fields or texture-recipe." },
            { regex: "^@/", message: "Worker-safe module: import other worker-safe modules by relative path." },
          ],
        },
      ],
    },
  },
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
