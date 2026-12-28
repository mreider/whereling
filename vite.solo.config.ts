import preact from "@preact/preset-vite";
import { defineConfig } from "vite";
import { version } from "./package.json" with { type: "json" };

/** Playtest build with no server. The answers are inside it. */
export default defineConfig({
  base: "./",
  publicDir: "web/public",
  plugins: [preact()],
  define: { __VERSION__: JSON.stringify(version) },
  // The playtest page cannot load pictures from files, so the sheet goes inside the script.
  build: { assetsInlineLimit: (f) => (f.endsWith(".png") ? true : undefined), outDir: "dist-solo", rollupOptions: { input: "solo.html" } },
});
