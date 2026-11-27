#!/usr/bin/env node
/**
 * Seeds the dev deployment with the demo neighbourhood and its photos.
 *
 *   npm run seed            upload seed/photos/** to Convex storage, then run seed:run with their ids
 *   npm run seed -- --reset run seed:reset first
 *
 * Needs a running deployment (`npm run convex`) with ALLOW_SEED=true.
 * Photo credits: docs/CREDITS.md.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const photoDir = join(root, "seed", "photos");
const TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

function convex(...args) {
  const result = spawnSync(process.execPath, [join(root, "scripts", "convex.mjs"), ...args], {
    cwd: root,
    encoding: "utf8",
    env: process.env,
  });
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout);
    throw new Error(`convex ${args.slice(0, 2).join(" ")} failed`);
  }
  return result.stdout.trim();
}

function listPhotos() {
  const files = [];
  for (const group of ["items", "covers", "people"]) {
    for (const name of readdirSync(join(photoDir, group)).sort()) {
      const ext = extname(name).toLowerCase();
      if (!(ext in TYPES)) continue;
      files.push({ key: `${group}/${name.slice(0, -ext.length)}`, path: join(photoDir, group, name), type: TYPES[ext] });
    }
  }
  return files;
}

async function main() {
  if (process.argv.includes("--reset")) {
    console.log("seed:reset", convex("run", "seed:reset"));
  }
  const photos = listPhotos();
  const urls = JSON.parse(convex("run", "seed:uploadUrls", JSON.stringify({ count: photos.length })));
  const ids = {};
  for (const [index, photo] of photos.entries()) {
    const response = await fetch(urls[index], {
      method: "POST",
      headers: { "Content-Type": photo.type },
      body: readFileSync(photo.path),
    });
    if (!response.ok) throw new Error(`upload of ${photo.key} failed: HTTP ${response.status}`);
    ids[photo.key] = (await response.json()).storageId;
  }
  console.log(`uploaded ${photos.length} photos`);
  console.log("seed:run", convex("run", "seed:run", JSON.stringify({ photos: ids })));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
