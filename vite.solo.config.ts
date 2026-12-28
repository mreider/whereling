import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

/** Playtest build with no server. The answers are inside it. */
export default defineConfig({
  base: "./",
  publicDir: "web/public",
  plugins: [preact()],
  build: { outDir: "dist-solo", rollupOptions: { input: "solo.html" } },
});
