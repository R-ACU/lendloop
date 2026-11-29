"use client";

import { useClerk } from "@clerk/nextjs";
import { Bell, ChevronDown, Globe, HandHelping, House, Inbox, LayoutGrid, LogOut, Moon, Package, Search, ShieldCheck, Sun, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../../../convex/_generated/api";
import { Avatar } from "@/components/ui/Avatar";
import { switchMode } from "@/components/ui/ThemeToggle";
import { useSlider } from "@/components/ui/useSlider";
import { cn } from "@/lib/cn";
import { useDelayed } from "@/lib/motion";
import { SessionProvider, useAppQuery, useSession } from "@/lib/session";
import { OnboardingGate } from "@/components/onboarding/Onboarding";
import { CommandPalette } from "./CommandPalette";
import { Logo } from "./Logo";

type NavKey = "browse" | "listings" | "requests" | "incoming" | "admin" | "me" | null;

function navKey(pathname: string): NavKey {
  if (pathname.startsWith("/browse") || pathname.startsWith("/tools")) return "browse";
  if (pathname.startsWith("/listings")) return "listings";
  if (pathname.startsWith("/requests")) return "requests";
  if (pathname.startsWith("/incoming")) return "incoming";
  if (pathname.startsWith("/admin")) return "admin";
  if (pathname.startsWith("/me")) return "me";
  return null;
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <Shell>{children}</Shell>
    </SessionProvider>
  );
}

/** Reads the route; kept inside Suspense so the rest of the shell can be prerendered. */
function ActiveNav({ render }: { render: (active: NavKey) => ReactNode }) {
  return <>{render(navKey(usePathname()))}</>;
}

function Shell({ children }: { children: ReactNode }) {
  const { me, ready, loading } = useSession();
  const incoming = useAppQuery(api.loans.incoming);
  const pending = incoming?.filter((r) => !r.expired).length ?? 0;
  const isAdmin = me?.role === "admin";
  const [palette, setPalette] = useState(false);
  const slow = useDelayed(!ready && loading, 400);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <div>
            <Logo href="/browse" />
          </div>
          <Suspense fallback={<nav className="seg mainnav" aria-label="Main" />}>
            <ActiveNav render={(active) => <MainNav active={active} pending={pending} isAdmin={isAdmin} />} />
          </Suspense>
          <div className="tb-right">
            <button type="button" className="kbar" onClick={() => setPalette(true)} data-tip="Search" aria-label="Search (Ctrl K)">
              <Search className="lucide" aria-hidden />
              <kbd>Ctrl K</kbd>
            </button>
            <Link href="/incoming" className="ibtn" data-tip={pending ? `${pending} new` : "Incoming"} aria-label={pending ? `${pending} new requests` : "Incoming requests"}>
              <Bell className="lucide" aria-hidden />
              {pending ? <span className="dot" /> : null}
            </Link>
            <UserMenu />
          </div>
        </div>
      </header>
      <main className="wrap">
        {ready ? (
          children
        ) : slow ? (
          <div aria-busy="true" aria-label="Loading">
            <div className="page-h">
              <div className="grow">
                <div className="sk" style={{ width: 140, height: 16, borderRadius: 999, marginBottom: 12 }} />
                <div className="sk" style={{ width: 220, height: 34, borderRadius: 999 }} />
              </div>
            </div>
            <div className="sk-grid">
              {Array.from({ length: 8 }, (_, i) => (
                <div key={i} className="sk sk-tile" />
              ))}
            </div>
          </div>
        ) : null}
      </main>
      <Suspense fallback={null}>
        <ActiveNav render={(active) => <TabBar active={active} pending={pending} />} />
      </Suspense>
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      {ready ? <OnboardingGate /> : null}
    </>
  );
}

function MainNav({ active, pending, isAdmin }: { active: NavKey; pending: number; isAdmin: boolean }) {
  const root = useSlider<HTMLElement>([active, isAdmin, pending > 0]);
  const items: { key: NavKey; href: string; label: string; Icon: typeof LayoutGrid; count?: number }[] = [
    { key: "browse", href: "/browse", label: "Browse", Icon: LayoutGrid },
    { key: "listings", href: "/listings", label: "Listings", Icon: Package },
    { key: "requests", href: "/requests", label: "Requests", Icon: HandHelping },
    { key: "incoming", href: "/incoming", label: "Incoming", Icon: Inbox, count: pending },
  ];
  if (isAdmin) items.push({ key: "admin", href: "/admin", label: "Admin", Icon: ShieldCheck });
  return (
    <nav ref={root} className="seg mainnav" aria-label="Main">
      <span className="seg-ind" aria-hidden />
      {items.map(({ key, href, label, Icon, count }) => (
        <Link key={key} href={href} className={cn("seg-item", active === key && "is-active")} aria-current={active === key ? "page" : undefined}>
          <Icon className="lucide" aria-hidden />
          {label}
          {count ? <span className="count-pill">{count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

function TabBar({ active, pending }: { active: NavKey; pending: number }) {
  const { me } = useSession();
  const root = useSlider<HTMLElement>([active, pending > 0]);
  const items: { key: NavKey; href: string; label: string; icon: ReactNode; badge?: number }[] = [
    { key: "browse", href: "/browse", label: "Home", icon: <House className="lucide" aria-hidden /> },
    { key: "listings", href: "/listings", label: "Listings", icon: <Package className="lucide" aria-hidden /> },
    { key: "requests", href: "/requests", label: "Requests", icon: <HandHelping className="lucide" aria-hidden /> },
    { key: "incoming", href: "/incoming", label: "Incoming", icon: <Inbox className="lucide" aria-hidden />, badge: pending },
    { key: "me", href: "/me", label: "You", icon: <Avatar member={me} size="xs" alt="" /> },
  ];
  return (
    <nav ref={root} className="tabbar seg" aria-label="Main (phone)">
      <span className="seg-ind" aria-hidden />
      {items.map(({ key, href, label, icon, badge }) => (
        <Link key={key} href={href} className={cn("seg-item", active === key && "is-active")} aria-current={active === key ? "page" : undefined}>
          {icon}
          {label}
          {badge ? <span className="badge">{badge}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

function UserMenu() {
  const { me } = useSession();
  const { signOut } = useClerk();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const isAdmin = me?.role === "admin";

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const item = (Icon: typeof Globe, label: string) => (
    <>
      <Icon className="lucide" aria-hidden />
      {label}
    </>
  );
  // The theme entry names the mode it switches to; CSS shows the right half (the mode is a class
  // on <html>, set before the first paint). It keeps the menu open, so a second press switches back.
  const actions: { key: string; content: ReactNode; run: () => void; keepOpen?: boolean }[] = [
    { key: "me", content: item(UserRound, "Your page"), run: () => router.push("/me") },
    ...(isAdmin ? [{ key: "admin", content: item(ShieldCheck, "Admin"), run: () => router.push("/admin") }] : []),
    { key: "home", content: item(Globe, "LendLoop home"), run: () => router.push("/") },
    {
      key: "theme",
      content: (
        <>
          <span className="to-dark">{item(Moon, "Dark mode")}</span>
          <span className="to-light">{item(Sun, "Light mode")}</span>
        </>
      ),
      run: switchMode,
      keepOpen: true,
    },
    { key: "out", content: item(LogOut, "Sign out"), run: () => void signOut({ redirectUrl: "/" }) },
  ];
  const run = (i: number) => {
    if (!actions[i]?.keepOpen) setOpen(false);
    actions[i]?.run();
  };

  return (
    <div ref={root} className={cn("dd", open && "open")}>
      <button
        type="button"
        className="user"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${me?.firstName ?? "Account"}, ${isAdmin ? "admin" : "member"}`}
        onClick={() => {
          setCursor(0);
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            setCursor(0);
            setOpen(true);
          } else if (open) {
            if (e.key === "Escape") setOpen(false);
            else if (e.key === "ArrowDown") {
              e.preventDefault();
              setCursor((c) => (c + 1) % actions.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setCursor((c) => (c - 1 + actions.length) % actions.length);
            } else if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              run(cursor);
            } else if (e.key === "Tab") setOpen(false);
          }
        }}
      >
        <Avatar member={me} size="sm" alt="" />
        <span className="uname">{me?.firstName ?? ""}</span>
        <span className={cn("role", isAdmin && "admin")} data-testid="role-badge">
          {isAdmin ? (
            <>
              <ShieldCheck className="lucide" aria-hidden />
              Admin
            </>
          ) : (
            "Member"
          )}
        </span>
        <ChevronDown className="lucide chev" aria-hidden />
      </button>
      <ul className="menu" role="menu" aria-label="Account">
        {actions.map((action, i) => (
          <li
            key={action.key}
            role="menuitem"
            className={cn(open && i === cursor && "kb")}
            onMouseEnter={() => setCursor(i)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(i)}
          >
            {action.content}
          </li>
        ))}
      </ul>
    </div>
  );
}
