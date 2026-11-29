// Builds the web app and packs it with app.json into glovology.ehpk.
// VITE_API_URL (an https origin) is baked into the build and added to the network whitelist;
// without it the packaged app runs the guard on the phone and skips Notion, voice notes and photos.
//   VITE_API_URL=https://api.example.com node scripts/pack.mjs

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const api = process.env.VITE_API_URL ?? "";
if (api && !/^https:\/\/[^/]+$/.test(api)) {
  console.error("VITE_API_URL must be a bare https origin, e.g. https://api.example.com");
  process.exit(1);
}

const run = (cmd, args, env = {}) =>
  execFileSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } });

run("npm", ["run", "build", "-w", "apps/web"], { VITE_API_URL: api });

const manifest = JSON.parse(readFileSync("app.json", "utf8"));
manifest.permissions = api
  ? [
      {
        name: "network",
        desc: "Glovology sends protocol text to its server to split it into steps, reads and writes Notion pages, and turns voice notes and protocol photos into text.",
        whitelist: [api],
      },
    ]
  : [];
const out = join(mkdtempSync(join(tmpdir(), "glovology-")), "app.json");
writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);

// The landing page's images only serve the website; the glasses package leaves them out.
rmSync("apps/web/dist/landing", { recursive: true, force: true });
rmSync("apps/web/dist/og.png", { force: true });
run("npx", ["evenhub", "pack", out, "apps/web/dist", "-o", "glovology.ehpk"]);
console.log(
  `Packed glovology.ehpk (version ${manifest.version}, API ${api || "none: on-device guard only"})`,
);
