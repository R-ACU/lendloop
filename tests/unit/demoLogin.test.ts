/** "Demo access" on the sign-in page: off by default, only Clerk test addresses on a dev instance. */
import { expect, test } from "vitest";
import { parseDemoAccounts } from "../../src/lib/demoLogin";

const DEV_KEY = "pk_test_placeholder";
const LIVE = "Alex|lender, admin|alex+clerk_test@example.com;Sam|borrower|sam+clerk_test@example.com";

test("off unless DEMO_LOGIN_ACCOUNTS is set", () => {
  expect(parseDemoAccounts(undefined, DEV_KEY)).toEqual([]);
  expect(parseDemoAccounts("  ", DEV_KEY)).toEqual([]);
});

test("reads name, role and address of each account", () => {
  expect(parseDemoAccounts(LIVE, DEV_KEY)).toEqual([
    { name: "Alex", role: "lender, admin", email: "alex+clerk_test@example.com" },
    { name: "Sam", role: "borrower", email: "sam+clerk_test@example.com" },
  ]);
});

test("off on a Clerk production instance, where the test code does not exist", () => {
  expect(parseDemoAccounts(LIVE, "pk_live_placeholder")).toEqual([]);
  expect(parseDemoAccounts(LIVE, undefined)).toEqual([]);
});

test("off as soon as one address is not a Clerk test address or an entry is malformed", () => {
  expect(parseDemoAccounts("Alex|lender|alex@example.com", DEV_KEY)).toEqual([]);
  expect(parseDemoAccounts("Alex|lender|alex+clerk_test@example.com;Remo|admin|remo@example.com", DEV_KEY)).toEqual([]);
  expect(parseDemoAccounts("Alex|alex+clerk_test@example.com", DEV_KEY)).toEqual([]);
  expect(parseDemoAccounts("Alex|lender|alex+clerk_test@example.com\" onmouseover=\"x", DEV_KEY)).toEqual([]);
});
