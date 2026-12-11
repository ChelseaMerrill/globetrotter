// Bundles the service worker (src/sw/sw.ts, built on Serwist) into public/sw.js.
// Runs before `next build` (npm "prebuild"). The output is generated, so it isn't committed.
import { build } from "esbuild";

await build({
  entryPoints: ["src/sw/sw.ts"],
  outfile: "public/sw.js",
  bundle: true,
  format: "iife",
  target: "es2020",
  minify: true,
  sourcemap: false,
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "warning",
});
console.log("Built public/sw.js");
