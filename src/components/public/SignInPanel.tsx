"use client";

/* eslint-disable @next/next/no-img-element -- static background photo from /public */
import { ClerkFailed, ClerkLoaded, ClerkLoading, SignIn } from "@clerk/nextjs";
import { ArrowLeft, HeartHandshake, ShieldCheck, Trees, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/shell/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useEnter } from "@/lib/motion";

/** Sign-in on a workshop photo with a frosted glass panel. Clerk renders the form itself. */
export function SignInPanel() {
  const panel = useEnter<HTMLDivElement>("rise", 60, true);
  return (
    <div className="signin">
      <div className="signin-bg" aria-hidden>
        <img src="/images/workshop.jpg" alt="" />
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
            Linden Quarter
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
            <SignIn routing="path" path="/sign-in" fallbackRedirectUrl="/browse" signUpFallbackRedirectUrl="/browse" />
          </ClerkLoaded>
        </div>
      </div>
      <span className="signin-credit">
        Photo: J.M.Schaefer,{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
          CC BY 4.0
        </a>
      </span>
    </div>
  );
}
