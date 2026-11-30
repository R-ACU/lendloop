import type { Metadata } from "next";
import { SignInPanel } from "@/components/public/SignInPanel";
import { parseDemoAccounts } from "@/lib/demoLogin";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  // Live demo only: read at build time on the server, never part of the repo (src/lib/demoLogin.ts).
  const demoAccounts = parseDemoAccounts(process.env.DEMO_LOGIN_ACCOUNTS, process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  return <SignInPanel demoAccounts={demoAccounts} />;
}
