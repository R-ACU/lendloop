import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { BORROWER_EMAIL, requireClerk, setMode, signIn } from "./helpers";

/**
 * "See both sides of a loan" for the README: one loan from request to return, with two signed-in
 * test users (Sam borrows, Alex lends). Writes cropped stills, two screen recordings and the
 * timings of the walkthrough into data/story/; `node scripts/story-assets.mjs` turns them into
 * docs/img/story-*.webp. Run with `npm run story` (light mode, desktop, headless).
 */
const OUT = path.resolve("data/story");
const VIEWPORT = { width: 1200, height: 760 };
const TOOL = "Hand truck";
const NOTE = "Library on Main St, by the bike racks";
const TIME = "Sat 10 to 12";

type Persona = { context: BrowserContext; page: Page; started: number };
const segments: { who: "sam" | "alex"; from: number; to: number }[] = [];

/** Signs in once without recording, then opens a recording context with the same session. */
async function persona(browser: Browser, name: "sam" | "alex", email: string | undefined, start: string): Promise<Persona> {
  const login = await browser.newContext({ viewport: VIEWPORT });
  const loginPage = await login.newPage();
  await setMode(loginPage, "light");
  await signIn(loginPage, start, email);
  const state = await login.storageState();
  await login.close();
  const context = await browser.newContext({
    viewport: VIEWPORT,
    colorScheme: "light",
    storageState: state,
    recordVideo: { dir: path.join(OUT, `video-${name}`), size: VIEWPORT },
  });
  const page = await context.newPage();
  const started = Date.now();
  await setMode(page, "light");
  // Headless recordings have no pointer: a small dot shows where the clicks go.
  await page.addInitScript(() => {
    addEventListener("DOMContentLoaded", () => {
      const dot = document.createElement("div");
      dot.setAttribute("aria-hidden", "true");
      dot.style.cssText =
        "position:fixed;z-index:2147483647;left:0;top:0;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(22,36,27,.55);box-shadow:0 0 0 3px rgba(255,255,255,.8);pointer-events:none;transition:transform .12s;transform:translate(-40px,-40px)";
      document.body.appendChild(dot);
      addEventListener("mousemove", (e) => (dot.style.transform = `translate(${e.clientX}px,${e.clientY}px)`), true);
      addEventListener("mousedown", () => (dot.style.scale = "0.75"), true);
      addEventListener("mouseup", () => (dot.style.scale = "1"), true);
    });
  });
  await page.goto(start);
  return { context, page, started };
}

/** Moves the pointer to the element in visible steps, then clicks it. */
async function glide(page: Page, target: Locator) {
  // The calendar re-renders its day buttons after a click: wait until the target holds still.
  await expect(target).toBeVisible();
  await page.waitForTimeout(250);
  const box = await target.boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
  await page.waitForTimeout(120);
  await target.click();
}

async function record(p: Persona, who: "sam" | "alex", run: () => Promise<void>) {
  const from = (Date.now() - p.started) / 1000;
  await run();
  segments.push({ who, from, to: (Date.now() - p.started) / 1000 });
}

const still = (locator: Locator, name: string) => locator.screenshot({ path: path.join(OUT, `${name}.png`), animations: "disabled" });

test("story: both sides of one loan, light desktop", async ({ browser }) => {
  requireClerk();
  test.setTimeout(240_000);
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const sam = await persona(browser, "sam", BORROWER_EMAIL, "/browse");
  await sam.page.getByRole("article").filter({ hasText: TOOL }).first().getByRole("link").first().click();
  await expect(sam.page.getByRole("heading", { level: 1, name: TOOL })).toBeVisible();
  const alex = await persona(browser, "alex", undefined, "/incoming");
  const card = alex.page.locator(".pend").filter({ hasText: TOOL }).filter({ has: alex.page.getByText("Sam", { exact: true }) });

  // 1. Sam asks for two days.
  await sam.page.waitForTimeout(800);
  const days = sam.page.locator(".cal-g .cd:not(.past):not(.booked):not(.ow) button");
  if ((await days.count()) < 4) await sam.page.getByRole("button", { name: "Next month" }).click();
  await record(sam, "sam", async () => {
    await glide(sam.page, days.nth(1));
    await glide(sam.page, days.nth(2));
    await glide(sam.page, sam.page.getByRole("button", { name: "Request to borrow" }));
    await expect(sam.page.getByRole("dialog", { name: "request sent" })).toBeVisible();
    await sam.page.waitForTimeout(1500);
  });
  await still(sam.page.getByRole("dialog", { name: "request sent" }).locator(".sheet-panel"), "1-request-sent");
  await sam.page.keyboard.press("Escape");

  // 2. and 3. Alex approves it with a free-text handover.
  await alex.page.reload();
  await expect(card).toHaveCount(1);
  await card.scrollIntoViewIfNeeded();
  const sheet = alex.page.getByRole("dialog", { name: "Where do you hand it over?" });
  await record(alex, "alex", async () => {
    await alex.page.waitForTimeout(600);
    await glide(alex.page, card.getByRole("button", { name: "Approve" }));
    await expect(sheet).toBeVisible();
    await alex.page.waitForTimeout(400);
    await sheet.getByLabel("Where and how Sam finds you").pressSequentially(NOTE, { delay: 35 });
    await sheet.getByLabel("Pickup time (optional)").click();
    await sheet.getByLabel("Pickup time (optional)").pressSequentially(TIME, { delay: 35 });
    await alex.page.waitForTimeout(700);
  });
  await still(sheet.locator(".sheet-panel"), "2-approve-sheet");
  const approved = alex.page.getByRole("dialog", { name: "approved" });
  await record(alex, "alex", async () => {
    await glide(alex.page, sheet.getByRole("button", { name: "Approve" }));
    await expect(approved).toContainText(`${NOTE} · ${TIME}`);
    await alex.page.waitForTimeout(1600);
  });
  await still(approved.locator(".sheet-panel"), "3-approved");
  await alex.page.keyboard.press("Escape");

  // 4. Sam's My requests: where and when to pick it up.
  const nowCard = sam.page.locator(".card.now");
  await record(sam, "sam", async () => {
    await glide(sam.page, sam.page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Requests" }));
    await expect(nowCard.getByTestId("pickup").filter({ hasText: NOTE })).toContainText(`Pick up: ${NOTE} · ${TIME}`);
    await sam.page.waitForTimeout(2200);
  });
  await sam.page.mouse.move(-10, -10);
  await still(nowCard, "4-pickup");

  // 6. Alex marks it returned; Sam's list shows the loan without any handover.
  await alex.page.goto("/listings");
  const loan = alex.page.locator(".loan").filter({ hasText: NOTE });
  await loan.getByRole("button", { name: "Mark returned" }).click();
  await expect(alex.page.getByText(/marked returned/)).toBeVisible();
  const row = sam.page.locator(".row").filter({ hasText: TOOL });
  await expect(row).toContainText("Returned");
  await expect(row.locator(".spot-chip")).toHaveCount(0);
  await expect(nowCard.getByTestId("pickup").filter({ hasText: NOTE })).toHaveCount(0);
  await sam.page.waitForTimeout(900);
  await still(row.locator("xpath=ancestor::*[contains(concat(' ', @class, ' '), ' card ')][1]"), "6-returned");

  // 5. The approval mail as n8n renders it (from `npm run mail:preview`): pointer to the app, no place.
  const mail = await browser.newPage({ viewport: { width: 640, height: 900 } });
  await mail.goto(pathToFileURL(path.resolve("docs/emails/approved.html")).href);
  await mail.waitForLoadState("networkidle");
  await mail.evaluate(() => document.fonts.ready);
  const info = mail.getByText("shared the pickup details in the app.").first();
  await expect(info).toBeVisible();
  const from = (await mail.getByText("From Sam", { exact: true }).first().boundingBox())!;
  const box = (await info.boundingBox())!;
  const top = from.y - 64;
  await mail.screenshot({ path: path.join(OUT, "5-email.png"), clip: { x: 40, y: top, width: 560, height: box.y + 84 - top }, fullPage: true });
  expect(await mail.content()).not.toMatch(/Main St|Library|bike racks|Sat 10/);

  const videos: Record<string, string> = {};
  for (const [who, p] of [["sam", sam], ["alex", alex]] as const) {
    const video = p.page.video()!;
    await p.context.close();
    videos[who] = path.relative(process.cwd(), await video.path()).split(path.sep).join("/");
  }
  writeFileSync(path.join(OUT, "timeline.json"), JSON.stringify({ videos, segments }, null, 2));
});
