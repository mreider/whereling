/**
 * Packs the built site into the Worker as one script, in dist/pack.
 * A fallback for places that cannot use Cloudflare's asset upload. Releases use .github/workflows/release.yml.
 * It spends one Worker request per file, so use a normal `wrangler deploy` for a real launch.
 *
 *   npm run build && npx tsx tools/pack.ts && npx wrangler deploy --config dist/pack/wrangler.json
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { ROOT } from "./content";

const client = join(ROOT, "dist/client");
const out = join(ROOT, "dist/pack");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2",
};
const files: Record<string, [type: string, base64: string]> = {};
for (const f of readdirSync(client, { recursive: true }) as string[]) {
  if (f === "_headers" || f === ".assetsignore" || statSync(join(client, f)).isDirectory()) continue;
  const type = TYPES[extname(f)];
  if (!type) throw new Error(`no content type for ${f}`);
  files["/" + f] = [type, readFileSync(join(client, f)).toString("base64")];
}
// The first block of _headers applies to every page.
const headers = Object.fromEntries(
  readFileSync(join(client, "_headers"), "utf8").split(/^(?=\/)/m)[0]!.split("\n").slice(1).filter((l) => l.trim())
    .map((l) => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]),
);

mkdirSync(out, { recursive: true });
writeFileSync(join(out, "files.js"), `export const files = ${JSON.stringify(files)};\nexport const headers = ${JSON.stringify(headers)};\n`);
writeFileSync(join(out, "index.js"), `import app from "../whereling/index.js";
import { files, headers } from "./files.js";
export default {
  fetch(req, env, ctx) {
    const path = new URL(req.url).pathname;
    if (path.startsWith("/api/")) return app.fetch(req, env, ctx);
    if (req.method !== "GET" && req.method !== "HEAD") return new Response(null, { status: 405, headers });
    const file = Object.hasOwn(files, path) ? files[path] : files["/index.html"];
    const html = file === files["/index.html"];
    const keep = html ? "no-cache" : path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=86400";
    const body = req.method === "HEAD" ? null : Uint8Array.from(atob(file[1]), (c) => c.charCodeAt(0));
    return new Response(body, { headers: { ...headers, "content-type": file[0], "cache-control": keep } });
  },
};
`);
const { assets, no_bundle, configPath, userConfigPath, topLevelName, definedEnvironments, rules, dev, ...config } = JSON.parse(readFileSync(join(ROOT, "dist/whereling/wrangler.json"), "utf8"));
writeFileSync(join(out, "wrangler.json"), JSON.stringify({ ...config, main: "index.js" }, null, 2));
console.log(`dist/pack: ${Object.keys(files).length} files`);
