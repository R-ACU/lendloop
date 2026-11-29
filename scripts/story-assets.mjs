#!/usr/bin/env node
/**
 * Turns the output of `playwright test --project=story` (data/story/) into the README pictures
 * of "See both sides of a loan":
 *
 *   docs/img/story-1-request-sent.webp ... story-6-returned.webp   cropped stills
 *   docs/img/story-walkthrough.webp                                 steps 1 to 4, animated
 *
 * Needs ffmpeg with libwebp on PATH (`npm run story` runs both steps).
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const src = join(root, "data", "story");
const out = join(root, "docs", "img");

function ffmpeg(args) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { encoding: "utf8" });
  if (r.error) throw new Error(`ffmpeg not found: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr}`);
}
const kb = (file) => `${Math.round(statSync(file).size / 1024)} KB`;

for (const name of readdirSync(src).filter((f) => /^\d-.+\.png$/.test(f)).sort()) {
  const target = join(out, `story-${name.replace(/\.png$/, ".webp")}`);
  // Stills are shot at 1x; anything wider than the README column is scaled down.
  ffmpeg(["-i", join(src, name), "-vf", "scale='min(1000,iw)':-2", "-c:v", "libwebp", "-quality", "86", "-compression_level", "6", target]);
  console.log(`${target.slice(root.length + 1)}  ${kb(target)}`);
}

const { videos, segments } = JSON.parse(readFileSync(join(src, "timeline.json"), "utf8"));
const inputs = Object.keys(videos);
const parts = segments.map((s, i) => {
  const input = inputs.indexOf(s.who);
  return `[${input}:v]trim=start=${s.from.toFixed(2)}:end=${s.to.toFixed(2)},setpts=PTS-STARTPTS,fps=12,scale=960:-2:flags=lanczos[s${i}]`;
});
const chain = `${parts.join(";")};${segments.map((_, i) => `[s${i}]`).join("")}concat=n=${segments.length}:v=1:a=0[v]`;
const anim = join(out, "story-walkthrough.webp");
ffmpeg([
  ...inputs.flatMap((who) => ["-i", join(root, videos[who])]),
  "-filter_complex",
  chain,
  "-map",
  "[v]",
  "-c:v",
  "libwebp_anim",
  "-loop",
  "0",
  "-quality",
  "62",
  "-compression_level",
  "6",
  "-an",
  anim,
]);
const seconds = segments.reduce((sum, s) => sum + (s.to - s.from), 0);
console.log(`${anim.slice(root.length + 1)}  ${kb(anim)}, ${seconds.toFixed(1)} s`);
