import { readFileSync } from "node:fs";
import { defineConfig } from "tsdown";

const pkg = JSON.parse(readFileSync("./package.json", "utf-8")) as { version: string };
const isProduction = process.env.NODE_ENV === "production";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  tsconfig: "./tsconfig.build.json",
  dts: {
    sourcemap: false,
  },
  clean: true,
  minify: isProduction,
  sourcemap: !isProduction,
  target: "es2022",
  platform: "neutral",
  fixedExtension: true,
  define: {
    __SETLISTFM_TS_VERSION__: JSON.stringify(pkg.version),
  },
  outDir: "dist",
});
