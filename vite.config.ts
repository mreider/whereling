import { cloudflare } from "@cloudflare/vite-plugin";
import preact from "@preact/preset-vite";
import { defineConfig } from "vite";
import { version } from "./package.json" with { type: "json" };

export default defineConfig({ publicDir: "web/public", plugins: [preact(), cloudflare()], define: { __VERSION__: JSON.stringify(version) } });
