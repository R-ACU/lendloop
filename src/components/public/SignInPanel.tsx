"use client";

import { ClerkFailed, ClerkLoaded, ClerkLoading, SignIn } from "@clerk/nextjs";
import { ArrowLeft, HeartHandshake, ShieldCheck, Trees, TriangleAlert } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/shell/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import handoff from "@/images/handoff.webp";
import type { DemoAccount } from "@/lib/demoLogin";
import { useEnter } from "@/lib/motion";
import { DemoAccess } from "./DemoAccess";

/**
 * Sign-in on a driveway photo with a frosted cream panel. Clerk renders the form itself. The live
 * demo adds one-click test accounts above it (`demoAccounts`, empty unless DEMO_LOGIN_ACCOUNTS is set).
 */
export function SignInPanel({ demoAccounts = [] }: { demoAccounts?: DemoAccount[] }) {
  const panel = useEnter<HTMLDivElement>("rise", 60, true);
  return (
    <div className="signin">
      <div className="signin-bg" aria-hidden>
        <Image src={handoff} alt="" fill preload sizes="100vw" quality={70} style={{ objectFit: "cover" }} />
        <div className="signin-shade" />
      </div>
      <Link href="/" className="back signin-back">
        <span className="icirc">
          <ArrowLeft className="lucide" aria-hidden />
        </span>
        Back
      </Link>
      <div ref={panel} className="glass">
        <div className="head">
          <Logo />
          <ThemeToggle />
        </div>
        <h1>Sign in to lend or borrow</h1>
        <div className="facts">
          <span className="chip">
            <HeartHandshake className="lucide" aria-hidden />
            Free, always
          </span>
          <span className="chip">
            <Trees className="lucide" aria-hidden />
            Palmetto Park
          </span>
          <span className="chip">
            <ShieldCheck className="lucide" aria-hidden />
            First name only
          </span>
        </div>
        <div className="signin-slot">
          <ClerkLoading>
            <div className="clerk-wait" aria-busy="true" aria-label="Loading sign-in">
              <div className="sk" style={{ height: 46, borderRadius: 999 }} />
              <div className="sk" style={{ height: 50 }} />
              <div className="sk" style={{ height: 50, borderRadius: 999 }} />
            </div>
          </ClerkLoading>
          <ClerkFailed>
            <div className="err" role="alert">
              <TriangleAlert className="lucide" aria-hidden />
              Sign-in is unavailable right now. Try again in a moment.
            </div>
          </ClerkFailed>
          <ClerkLoaded>
            {demoAccounts.length > 0 && <DemoAccess accounts={demoAccounts} />}
            <SignIn routing="path" path="/sign-in" fallbackRedirectUrl="/browse" signUpFallbackRedirectUrl="/browse" />
          </ClerkLoaded>
        </div>
      </div>
    </div>
  );
}
