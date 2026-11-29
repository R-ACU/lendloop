import { expect, test, type Browser, type Page } from "@playwright/test";
import { BORROWER_EMAIL, convex, requireClerk, signIn } from "./helpers";

/**
 * Both sides of one loan, each signed in as their own Clerk test user: Sam (borrower) asks for
 * Alex's hand truck, Alex (owner, the main test user) approves with a free-text handover, Sam sees
 * it, Alex marks it returned, and the note is gone for Sam and in Convex.
 */
test.describe.configure({ mode: "serial" });
test.beforeEach(() => requireClerk());

const TOOL = "Hand truck";
const NOTE = "Corner of Palm St, by the red mailbox";
const TIME = "Sun 9 to 10";

const loansTable = () => convex("data", "loans", "--limit", "500", "--format", "jsonLines");

async function persona(browser: Browser, path: string, email?: string): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await signIn(page, path, email);
  return page;
}

test("both sides: the borrower sees the free-text handover, and returning the tool deletes it", async ({ browser }) => {
  test.setTimeout(120_000);
  // Sam asks for two free days.
  const sam = await persona(browser, "/browse", BORROWER_EMAIL);
  await sam.getByRole("article").filter({ hasText: TOOL }).first().getByRole("link").first().click();
  await expect(sam.getByRole("heading", { level: 1, name: TOOL })).toBeVisible();
  const days = sam.locator(".cal-g .cd:not(.past):not(.booked):not(.ow) button");
  await expect(days.first()).toBeVisible();
  if ((await days.count()) < 4) await sam.getByRole("button", { name: "Next month" }).click();
  await days.nth(1).click();
  await days.nth(2).click();
  await sam.getByRole("button", { name: "Request to borrow" }).click();
  await expect(sam.getByRole("dialog", { name: "request sent" })).toBeVisible();
  await sam.keyboard.press("Escape");

  // Alex approves it with a note only Sam will see.
  const alex = await persona(browser, "/incoming");
  const card = alex.locator(".pend").filter({ hasText: TOOL }).filter({ has: alex.getByText("Sam", { exact: true }) });
  await expect(card).toHaveCount(1);
  await card.getByRole("button", { name: "Approve" }).click();
  const sheet = alex.getByRole("dialog", { name: "Where do you hand it over?" });
  await sheet.getByLabel("Where and how Sam finds you").fill(NOTE);
  await sheet.getByLabel("Pickup time (optional)").fill(TIME);
  await sheet.getByRole("button", { name: "Approve" }).click();
  await expect(alex.getByRole("dialog", { name: "approved" })).toContainText(`${NOTE} · ${TIME}`);
  await alex.keyboard.press("Escape");

  // Sam sees it: shortened chip in the list (full line as tooltip) and the full line on the item page.
  await sam.goto("/requests");
  const row = sam.locator(".row").filter({ hasText: TOOL });
  await expect(row.locator(".spot-chip")).toHaveAttribute("data-tip", `Pick up: ${NOTE} · ${TIME}`);
  await row.click();
  await expect(sam.getByRole("heading", { level: 1, name: TOOL })).toBeVisible();
  // Next keeps recently visited pages alive but hidden; only what Sam can see counts.
  const pickup = sam.getByTestId("pickup").filter({ visible: true });
  await expect(pickup).toHaveCount(1);
  await expect(pickup).toContainText(`Pick up: ${NOTE} · ${TIME}`);
  expect(loansTable()).toContain(NOTE);

  // Alex marks it returned: Sam's item page has no handover any more, and Convex stores none.
  await alex.goto("/listings");
  const loan = alex.locator(".loan").filter({ hasText: NOTE });
  await expect(loan.getByTestId("pickup")).toContainText(`Hand over: ${NOTE} · ${TIME}`);
  await loan.getByRole("button", { name: "Mark returned" }).click();
  await expect(alex.getByText(/marked returned/)).toBeVisible();
  await expect(pickup).toHaveCount(0);
  // Back on My requests (in-app, the page Next kept alive): returned, no chip, no note.
  await sam.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Requests" }).click();
  await expect(row).toContainText("Returned");
  await expect(row.locator(".spot-chip")).toHaveCount(0);
  await expect(sam.locator("main")).not.toContainText("red mailbox");
  await expect.poll(() => loansTable()).not.toContain("red mailbox");
});
