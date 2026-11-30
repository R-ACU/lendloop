"use client";

import { useSignIn } from "@clerk/nextjs";
import { ArrowRight, KeyRound, LoaderCircle, TriangleAlert } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import pAlex from "@/images/p-alex.webp";
import pSam from "@/images/p-sam.webp";
import { CLERK_TEST_CODE, type DemoAccount } from "@/lib/demoLogin";

const PHOTOS: Record<string, StaticImageData> = { alex: pAlex, sam: pSam };

/**
 * One-click sign-in for the public live demo. Each button runs Clerk's ordinary email-code
 * sign-in for a Clerk test address (`+clerk_test@`, development instance only, fixed code), so
 * there is no shortcut around Clerk: the session is a normal Clerk session and Convex checks
 * its token like any other. Rendered only when the deployment sets DEMO_LOGIN_ACCOUNTS.
 */
export function DemoAccess({ accounts }: { accounts: DemoAccount[] }) {
  const { signIn } = useSignIn();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function open(account: DemoAccount) {
    if (!signIn || busy) return;
    setBusy(account.email);
    setError(null);
    try {
      const sent = await signIn.emailCode.sendCode({ emailAddress: account.email });
      if (sent.error) throw sent.error;
      const verified = await signIn.emailCode.verifyCode({ code: CLERK_TEST_CODE });
      if (verified.error) throw verified.error;
      if (signIn.status !== "complete") throw new Error(`sign-in ${signIn.status}`);
      const done = await signIn.finalize({
        navigate: async ({ decorateUrl }) => {
          const url = decorateUrl("/browse");
          if (url.startsWith("http")) window.location.href = url;
          else router.push(url);
        },
      });
      if (done.error) throw done.error;
    } catch {
      setBusy(null);
      setError("The demo sign-in did not work. Try again in a moment.");
    }
  }

  return (
    <section className="demo-access" aria-labelledby="demo-access-title">
      <div className="demo-head">
        <span className="icirc">
          <KeyRound className="lucide" aria-hidden />
        </span>
        <div>
          <h2 id="demo-access-title">Demo access</h2>
          <p>Invented data, reset every night</p>
        </div>
      </div>
      <div className="demo-btns">
        {accounts.map((account) => {
          const photo = PHOTOS[account.name.toLowerCase()];
          const isBusy = busy === account.email;
          return (
            <button
              key={account.email}
              type="button"
              className="demo-btn"
              onClick={() => open(account)}
              disabled={!signIn || (busy !== null && !isBusy)}
              aria-busy={isBusy || undefined}
              aria-label={`${account.name} (${account.role})`}
            >
              <span className="pp sm" aria-hidden>
                {photo ? <Image src={photo} alt="" width={28} height={28} /> : <span>{account.name.slice(0, 1).toUpperCase()}</span>}
              </span>
              <span className="demo-who">
                <b>{account.name}</b>
                <span>{account.role}</span>
              </span>
              <span className="demo-go" aria-hidden>
                {isBusy ? <LoaderCircle className="lucide spin" /> : <ArrowRight className="lucide" />}
              </span>
            </button>
          );
        })}
      </div>
      {error && (
        <div className="err" role="alert">
          <TriangleAlert className="lucide" aria-hidden />
          {error}
        </div>
      )}
    </section>
  );
}
