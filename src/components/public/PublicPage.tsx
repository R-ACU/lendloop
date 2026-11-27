"use client";

/* eslint-disable @next/next/no-img-element -- three static decorative photos from /public */
import { useQuery } from "convex/react";
import { ArrowRight, HeartHandshake, LogIn, Package, ShieldCheck, UsersRound } from "lucide-react";
import Link from "next/link";
import { api } from "../../../convex/_generated/api";
import { Logo } from "@/components/shell/Logo";
import { CountUp } from "@/components/ui/CountUp";
import { Rise } from "@/components/ui/Rise";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { category } from "@/lib/categories";
import { EntranceContext, useDelayed, useFirstVisit } from "@/lib/motion";

/** Decorative photos (CC0 / CC BY, see docs/CREDITS.md), not listings: the public page shows no listing photos. */
const COLLAGE = [
  { src: "/images/stand-mixer-1.jpg", cat: "kitchen" as const },
  { src: "/images/tent-1.jpg", cat: "camping_outdoor" as const },
  { src: "/images/socket-set-1.jpg", cat: "hand_tools" as const },
];

/** Signed-out landing page: what LendLoop is and which tools are listed (name and category only). */
export function PublicPage() {
  const tools = useQuery(api.tools.listPublic);
  const first = useFirstVisit("public");
  const slow = useDelayed(tools === undefined);

  return (
    <EntranceContext.Provider value={first}>
      <header className="topbar pub">
        <div className="wrap">
          <div>
            <Logo />
          </div>
          <div className="tb-right">
            <ThemeToggle />
            <Link href="/sign-in" className="btn btn-card">
              <LogIn className="lucide" aria-hidden />
              Sign in
            </Link>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="bento" style={{ marginTop: 12 }}>
          <Rise className="card pub-hero">
            <div className="pub-facts">
              <span className="chip lg">
                <HeartHandshake className="lucide" aria-hidden />
                Free, always
              </span>
              <span className="chip lg">
                <Package className="lucide" aria-hidden />
                {tools ? <CountUp value={tools.length} /> : null} tools
              </span>
              <span className="chip lg">
                <UsersRound className="lucide" aria-hidden />
                Neighbours only
              </span>
            </div>
            <h1>
              Borrow what you need. <span>Lend what you don&apos;t.</span>
            </h1>
            <div>
              <Link href="/sign-in" className="btn btn-primary btn-lg">
                Sign in to lend or borrow
                <ArrowRight className="lucide" aria-hidden />
              </Link>
            </div>
          </Rise>
          <div className="collage" aria-hidden>
            {COLLAGE.map((photo, i) => {
              const c = category(photo.cat);
              return (
                <Rise key={photo.src} className="photo" delay={80 + i * 60}>
                  <img src={photo.src} alt="" />
                  <span className="tag">
                    <span className="icirc">
                      <c.Icon className="lucide" />
                    </span>
                    {c.label}
                  </span>
                </Rise>
              );
            })}
          </div>
        </div>

        <div className="sec-h">
          <h2>
            Listed now <span className="count-pill">{tools?.length ?? 0}</span>
          </h2>
        </div>
        {tools === undefined ? (
          slow ? (
            <div className="pub-grid" aria-busy="true">
              {Array.from({ length: 10 }, (_, i) => (
                <div key={i} className="sk" style={{ aspectRatio: "1 / 1", borderRadius: 26 }} />
              ))}
            </div>
          ) : null
        ) : tools.length === 0 ? (
          <div className="card state-card">
            <b>No tools listed yet</b>
            <span>Be the first to lend one.</span>
          </div>
        ) : (
          <ul className="pub-grid" style={{ listStyle: "none", margin: 0, padding: 0 }} aria-label="Listed tools">
            {tools.map((tool, i) => {
              const c = category(tool.category);
              return (
                <Rise as="li" key={tool._id} className="ptile" delay={120 + Math.min(i, 14) * 30}>
                  <div className="cat-art" aria-hidden>
                    <c.Icon className="lucide" />
                  </div>
                  <b>{tool.name}</b>
                  <small>
                    <c.Icon className="lucide" aria-hidden />
                    {c.label}
                  </small>
                </Rise>
              );
            })}
          </ul>
        )}
        <p className="pub-foot">
          <ShieldCheck className="lucide" aria-hidden />
          Owners, photos and dates are visible to signed-in neighbours only.
        </p>
      </main>
    </EntranceContext.Provider>
  );
}
