/**
 * "Demo access" on the sign-in page of the public live demo. Off unless the deployment sets
 * DEMO_LOGIN_ACCOUNTS (read on the server at build time, never in the repo):
 *
 *   DEMO_LOGIN_ACCOUNTS="Alex|lender, admin|alex+clerk_test@example.com;Sam|borrower|sam+clerk_test@example.com"
 *
 * The buttons sign in through Clerk's normal email-code flow. That only works without a real
 * inbox for Clerk test addresses (`+clerk_test@`) on a Clerk development instance, where the code
 * is always 424242 (documented by Clerk, not a secret). Any other address or a production key
 * turns the box off, so it can never become a way into a real account.
 */
export type DemoAccount = { name: string; role: string; email: string };

/** Clerk's fixed verification code for `+clerk_test` addresses on development instances. */
export const CLERK_TEST_CODE = "424242";

const TEST_ADDRESS = /^[a-z0-9._-]+\+clerk_test@[a-z0-9.-]+\.[a-z]{2,}$/i;

export function parseDemoAccounts(raw: string | undefined, publishableKey: string | undefined): DemoAccount[] {
  if (!raw?.trim() || !publishableKey?.startsWith("pk_test_")) return [];
  const accounts: DemoAccount[] = [];
  for (const entry of raw.split(";")) {
    if (!entry.trim()) continue;
    const [name, role, email] = entry.split("|").map((part) => part.trim());
    if (!name || !role || !email || !TEST_ADDRESS.test(email)) return [];
    if (name.length > 20 || role.length > 30) return [];
    accounts.push({ name, role, email });
  }
  return accounts.slice(0, 4);
}
