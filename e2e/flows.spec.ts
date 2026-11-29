import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { convex, requireClerk, signIn } from "./helpers";

/**
 * Signed-in flows against the seeded neighbourhood (see global.setup.ts): the test user owns
 * Alex's tools and loans and is an admin. Runs in order; each test changes data the next one sees.
 */
test.describe.configure({ mode: "serial" });

test.beforeEach(() => requireClerk());

async function openTool(page: Page, name: string) {
  await page.goto("/browse");
  await page.getByRole("article").filter({ hasText: name }).first().getByRole("link").first().click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("browse: hero, all twelve categories, filtering and the role badge", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("heading", { name: /^Hi, / })).toBeVisible();
  await expect(page.getByLabel("Your loans")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Around you" })).toBeVisible();
  const cats = page.getByRole("tablist", { name: "Category" }).getByRole("tab");
  await expect(cats).toHaveCount(13);
  await page.getByRole("tab", { name: /Garden/ }).click();
  for (const text of await page.getByRole("article").allInnerTexts()) expect(text).toContain("Garden");
  // Custom dropdown, keyboard only.
  const status = page.getByRole("combobox", { name: "Status" });
  await status.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(status).toContainText("Available");
  await expect(page.getByTestId("role-badge")).toHaveText(/Admin/);
  await expect(page.getByRole("link", { name: "Admin" })).toBeVisible();
});

/** Every loan row of the local deployment as JSON text (to check what Convex stores). */
function loansTable(): string {
  return convex("data", "loans", "--limit", "500", "--format", "jsonLines");
}

test("item page: request a date range, the success popup, and Convex rejects a duplicate with its message", async ({ page }) => {
  await signIn(page);
  await openTool(page, "Stand mixer");
  const days = page.locator(".cal-g .cd:not(.past):not(.booked):not(.ow) button");
  // Near the end of a month the current page has too few free days: use the next month.
  await expect(days.first()).toBeVisible();
  if ((await days.count()) < 6) await page.getByRole("button", { name: "Next month" }).click();
  await days.nth(3).click();
  await days.nth(4).click();
  await page.getByLabel(/Note for/).fill("For a birthday cake");
  await page.getByRole("button", { name: "Request to borrow" }).click();
  // Full-screen confirmation: headline, tool, dates; focus inside, Escape closes, focus comes back.
  const popup = page.getByRole("dialog", { name: "request sent" });
  await expect(popup).toBeVisible();
  await expect(popup.getByRole("heading", { name: "request sent." })).toBeVisible();
  await expect(popup).toContainText("Stand mixer");
  await expect(popup).toContainText(/gets a note/);
  await expect(popup.getByRole("link", { name: "See my requests" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(popup.getByRole("link", { name: "See my requests" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(popup).toBeHidden();
  await expect(page.getByRole("button", { name: "Requested" })).toBeFocused();

  await days.nth(3).click();
  await days.nth(4).click();
  await page.getByRole("button", { name: "Request to borrow" }).click();
  await expect(page.locator(".err[role=alert]")).toContainText("You already asked for these days.");
});

test("request popup: click outside closes it, See my requests opens the list", async ({ page }) => {
  await signIn(page);
  await openTool(page, "Paddleboard");
  const days = page.locator(".cal-g .cd:not(.past):not(.booked):not(.ow) button");
  await expect(days.first()).toBeVisible();
  if ((await days.count()) < 8) await page.getByRole("button", { name: "Next month" }).click();
  await days.nth(6).click();
  await days.nth(6).click();
  await page.getByRole("button", { name: "Request to borrow" }).click();
  const popup = page.getByRole("dialog", { name: "request sent" });
  await expect(popup).toBeVisible();
  await page.mouse.click(8, 8);
  await expect(popup).toBeHidden();

  await days.nth(8).click();
  await days.nth(8).click();
  await page.getByRole("button", { name: "Request to borrow" }).click();
  await expect(popup).toBeVisible();
  await popup.getByRole("link", { name: "See my requests" }).click();
  await expect(page.getByRole("heading", { name: "My requests" })).toBeVisible();
  await expect(popup).toBeHidden();
});

test("my requests: cancel an own pending request", async ({ page }) => {
  await signIn(page, "/requests");
  await expect(page.getByRole("heading", { name: "My requests" })).toBeVisible();
  // The loan the test user borrows (seed: Maya's drill) says where to pick it up; never more than that.
  await expect(page.getByTestId("pickup").first()).toContainText("Pick up: Library on Main St, by the bike racks · Sat 10 to 12");
  const cancel = page.getByRole("button", { name: /Cancel request for Stand mixer/ }).first();
  await cancel.click();
  await expect(page.getByText("Request cancelled")).toBeVisible();
  await expect(page.getByRole("link", { name: /Stand mixer/ }).first()).toContainText("Cancelled");
});

test("incoming: approve with a free-text handover, and decline another", async ({ page }) => {
  await signIn(page, "/incoming");
  const cards = page.locator(".pend");
  const before = await cards.count();
  expect(before).toBeGreaterThan(1);
  const approvable = cards.filter({ has: page.getByRole("button", { name: "Approve", disabled: false }) });
  await approvable.first().getByRole("button", { name: "Approve" }).click();

  const sheet = page.getByRole("dialog", { name: "Where do you hand it over?" });
  await expect(sheet).toBeVisible();
  // No predefined spots: one free-text note (required; Convex would refuse an empty one too).
  await expect(sheet.getByRole("radio")).toHaveCount(0);
  await expect(sheet).toContainText("It is deleted when the tool is back.");
  await sheet.getByRole("button", { name: "Approve" }).click();
  await expect(sheet.getByRole("alert")).toContainText("Say where");
  const note = sheet.getByLabel(/Where and how .* finds you/);
  await expect(note).toHaveAttribute("maxlength", "140");
  await note.fill("Blue gate, 14 Palm St");
  await sheet.getByLabel("Pickup time (optional)").fill("Sat 10 to 12");
  await sheet.getByRole("button", { name: "Approve" }).click();

  const popup = page.getByRole("dialog", { name: "approved" });
  await expect(popup).toBeVisible();
  await expect(popup).toContainText("Blue gate, 14 Palm St · Sat 10 to 12");
  await page.keyboard.press("Escape");
  await expect(popup).toBeHidden();
  await expect(cards).toHaveCount(before - 1);
  expect(loansTable()).toContain("Blue gate, 14 Palm St");

  await cards.first().getByRole("button", { name: "Decline" }).click();
  await expect(page.getByText("Declined", { exact: true }).first()).toBeVisible();
  await expect(cards).toHaveCount(before - 2);
  await expect(page.getByRole("heading", { name: "Decided" })).toBeVisible();
});

test("handover: the owner sees it on the loan, and marking it returned deletes the note in Convex", async ({ page }) => {
  await signIn(page, "/listings");
  const loan = page.locator(".loan").filter({ hasText: "Blue gate, 14 Palm St" });
  await expect(loan).toHaveCount(1);
  await expect(loan.getByTestId("pickup")).toContainText("Hand over: Blue gate, 14 Palm St · Sat 10 to 12");
  await loan.getByRole("button", { name: "Mark returned" }).click();
  await expect(page.getByText(/marked returned/)).toBeVisible();
  await expect.poll(() => loansTable()).not.toContain("Blue gate");
});

test("my listings: add a tool with a photo, edit it, mark a loan returned, delete it", async ({ page }) => {
  await signIn(page, "/listings");
  await page.getByRole("button", { name: "Add tool" }).first().click();
  await page.locator('input[type="file"]').setInputFiles(path.resolve("seed/photos/items/projector.webp"));
  await expect(page.getByRole("group", { name: "Cover photo" })).toBeVisible();
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Give it a name.")).toBeVisible();
  await page.getByLabel("Name").fill("Tile cutter");
  await page.getByRole("combobox", { name: "Category" }).click();
  await page.getByRole("option", { name: "Hand tools" }).click();
  await page.getByRole("tab", { name: "Like new" }).click();
  await page.getByLabel("Description").fill("Manual cutter up to 60 cm, with spare wheel.");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Tile cutter is live")).toBeVisible();
  const tile = page.getByRole("article").filter({ hasText: "Tile cutter" });
  await expect(tile).toBeVisible();

  await tile.hover();
  await tile.getByRole("button", { name: "Edit Tile cutter" }).click();
  await expect(page.getByRole("heading", { name: "Edit tool" })).toBeVisible();
  await page.getByLabel("Name").fill("Tile cutter 60");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved")).toBeVisible();

  const loan = page.locator(".loan").first();
  if ((await loan.count()) > 0) {
    await expect(loan.getByText(/Automation/)).toBeVisible();
    await loan.getByRole("button", { name: "Mark returned" }).click();
    await expect(page.getByText(/marked returned/)).toBeVisible();
  }

  const edited = page.getByRole("article").filter({ hasText: "Tile cutter 60" });
  await edited.hover();
  await edited.getByRole("button", { name: "Delete Tile cutter 60" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Listing deleted")).toBeVisible();
  await expect(edited).toHaveCount(0);
});

test("your page: edit bio and accent", async ({ page }) => {
  await signIn(page, "/me");
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Bio").fill("Weekend woodworker. Ask me about the saw.");
  await page.getByRole("radio", { name: "Indigo" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Profile saved")).toBeVisible();
  await expect(page.getByText("Weekend woodworker. Ask me about the saw.")).toBeVisible();
  await expect(page.locator(".pa-indigo")).toHaveCount(1);
});

test("admin: trusted toggle, automation health, remove a listing with confirmation", async ({ page }) => {
  await signIn(page, "/admin");
  await expect(page.getByRole("heading", { name: "All loans" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Automation health" })).toBeVisible();
  const toggle = page.getByRole("switch").first();
  const was = await toggle.getAttribute("aria-checked");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", was === "true" ? "false" : "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", was ?? "false");

  const remove = page.getByRole("button", { name: /^Remove / }).first();
  const label = (await remove.getAttribute("aria-label")) ?? "";
  await remove.click();
  await page.getByRole("dialog").getByLabel("Reason").fill("Duplicate listing");
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("status").getByText("Listing removed")).toBeVisible();
  await expect(page.getByRole("button", { name: label, exact: true })).toHaveCount(0);
});
