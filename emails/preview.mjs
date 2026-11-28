#!/usr/bin/env node
/**
 * `npm run mail:preview`: renders every notification template with invented sample data into
 * docs/emails/*.html and takes a headless screenshot of each (600 px wide, light) into
 * docs/img/email-*.webp for the README.
 *
 *   node emails/preview.mjs            HTML and screenshots
 *   node emails/preview.mjs --no-shots HTML only
 *
 * Images and the Allo font are referenced relative to docs/emails/, so the files open from disk.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { renderEmail } from "./render.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const OUT = join(ROOT, "docs", "emails");
const SHOTS = join(ROOT, "docs", "img");

const templates = Object.fromEntries(
  readdirSync(join(HERE, "templates"))
    .filter((f) => f.endsWith(".html"))
    .map((f) => [f.replace(/\.html$/, ""), readFileSync(join(HERE, "templates", f), "utf8")]),
);
const config = {
  appUrl: "https://app.lendloop.example",
  assetUrl: "../../emails/img",
  fontUrl: "../../src/fonts/allo/AlloVariableFriendly-Latin.woff2",
};

// Invented people and tools. Exactly the fields the backend sends, nothing more.
const dates = { start: "2026-12-04", end: "2026-12-06" };
const SAMPLES = [
  ["welcome", "user.welcome", { recipient: { firstName: "Maya" } }],
  ["request", "loan.requested", { recipient: { firstName: "Sam" }, counterpart: { firstName: "Maya" }, tool: { name: "Pressure washer" }, dates }],
  ["approved", "loan.approved", { recipient: { firstName: "Maya" }, counterpart: { firstName: "Sam" }, tool: { name: "Pressure washer" }, dates, handover: { spot: "Library steps" } }],
  ["approved-my-place", "loan.approved", { recipient: { firstName: "Maya" }, counterpart: { firstName: "Sam" }, tool: { name: "Pressure washer" }, dates }],
  ["declined", "loan.declined", { recipient: { firstName: "Jonas" }, counterpart: { firstName: "Priya" }, tool: { name: "Hedge trimmer" }, dates: { start: "2026-12-05", end: "2026-12-06" } }],
  ["cancelled", "loan.cancelled", { recipient: { firstName: "Alex" }, counterpart: { firstName: "Lea" }, tool: { name: "Camping tent" }, dates: { start: "2026-12-11", end: "2026-12-13" } }],
  ["returned", "loan.returned", { recipient: { firstName: "Lea" }, counterpart: { firstName: "Alex" }, tool: { name: "Cordless drill" }, dates: { start: "2026-11-24", end: "2026-11-26" } }],
  ["overdue", "loan.overdue", { recipient: { firstName: "Jonas" }, counterpart: { firstName: "Tom" }, tool: { name: "Extension ladder" }, dates: { end: "2026-11-25" }, daysOverdue: 3 }],
];

mkdirSync(OUT, { recursive: true });
const files = [];
for (const [file, type, event] of SAMPLES) {
  const mail = renderEmail(type, event, config, templates);
  const path = join(OUT, `${file}.html`);
  writeFileSync(path, mail.html);
  files.push([file, path]);
  console.log(`docs/emails/${file}.html  ${mail.subject}`);
}

if (!process.argv.includes("--no-shots")) {
  const { chromium } = await import("@playwright/test");
  mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 900 }, deviceScaleFactor: 1, colorScheme: "light" });
    for (const [file, path] of files) {
      if (file === "approved-my-place") continue;
      await page.goto(pathToFileURL(path).href);
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
      const png = await page.screenshot({ fullPage: true });
      // Playwright writes PNG or JPEG only; the browser itself encodes WebP.
      const webp = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext("2d").drawImage(img, 0, 0);
        return canvas.toDataURL("image/webp", 0.82).split(",")[1];
      }, png.toString("base64"));
      writeFileSync(join(SHOTS, `email-${file}.webp`), Buffer.from(webp, "base64"));
      console.log(`docs/img/email-${file}.webp`);
    }
  } finally {
    await browser.close();
  }
}
