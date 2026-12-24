import { defineConfig } from "tsup"

// Cleaning in watch mode would break whatever is reading `dist/`.
export default defineConfig((options) => ({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  // Native TS 7 emits declarations because rollup-plugin-dts relies on removed TS APIs.
  dts: false,
  onSuccess: "tsc --emitDeclarationOnly && bun scripts/declarations.mjs",
  clean: !options.watch,
  sourcemap: true,
  treeshake: true,
  external: ["@react-email/render"],
  target: "node20",
}))
