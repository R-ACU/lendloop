"use client";

import { useQuery } from "convex/react";
import { ArrowRight, ChevronDown, EyeOff, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { api } from "../../../convex/_generated/api";
import { category, CATEGORY_META, type Category } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { EASE, motionReduced, useDelayed } from "@/lib/motion";
import { categoryCounts, shelfTools, SHORT_LABEL } from "@/lib/publicTools";
import { foldCount } from "@/lib/landscape";

const DISPLAY_ORDER = CATEGORY_META.map((c) => c.key);
const GAP = 8;

/**
 * "Available right now", live from Convex (`tools.listPublic`: id, name and category, nothing
 * else). Category pills with counts on one calm line (the rest folds into "n more" on wide
 * screens, scrolls sideways on phones); the shelf below shows the six newest names, or every
 * name of the picked category. No owner, no photo, no location: those need a sign-in.
 */
export function Available() {
  const tools = useQuery(api.tools.listPublic);
  const slow = useDelayed(tools === undefined);
  const pills = tools ? categoryCounts(tools, DISPLAY_ORDER) : [];

  const rowRef = useRef<HTMLUListElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLLIElement>(null);
  const shelfRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);

  const [folded, setFolded] = useState(0);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Category | null>(null);
  const [shown, setShown] = useState<Category | null>(null);
  const [phase, setPhase] = useState<"in" | "out" | "on">("in");

  // One line of pills on wide screens: measure them and fold what does not fit.
  const measure = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;
    if (window.innerWidth <= 860) return setFolded(0);
    const widths = [...row.querySelectorAll<HTMLElement>("li[data-pill]")].map((li) => li.offsetWidth);
    setFolded(foldCount(widths, GAP, row.clientWidth, moreRef.current?.offsetWidth ?? 110));
  }, []);
  useEffect(() => {
    // The observer reports the first size before the next paint, and again on every resize.
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(wrap);
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure, pills.length]);

  // Names fade in once they are on the shelf (first data, and after every swap).
  useEffect(() => {
    if (!tools || phase !== "in") return;
    let b = 0;
    const a = requestAnimationFrame(() => (b = requestAnimationFrame(() => setPhase("on"))));
    return () => {
      cancelAnimationFrame(a);
      cancelAnimationFrame(b);
    };
  }, [tools, phase, shown]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const toggleMore = () => {
    const wrap = wrapRef.current;
    const h0 = wrap?.getBoundingClientRect().height ?? 0;
    flushSync(() => setOpen((o) => !o));
    const h1 = wrap?.getBoundingClientRect().height ?? 0;
    if (wrap && !motionReduced() && Math.abs(h1 - h0) > 1) wrap.animate([{ height: `${h0}px` }, { height: `${h1}px` }], { duration: 420, easing: EASE });
  };

  const select = (cat: Category | null, focusBack = false) => {
    const next = cat === picked ? null : cat;
    if (focusBack && picked) rowRef.current?.querySelector<HTMLElement>(`[data-cat="${picked}"]`)?.focus({ preventScroll: true });
    setPicked(next);
    timers.current.forEach(clearTimeout);
    timers.current = [];
    const shelf = shelfRef.current;
    if (!shelf || motionReduced()) {
      setShown(next);
      setPhase("on");
      return;
    }
    // Old names fade out, the shelf holds its height, swaps, grows or shrinks to the new names.
    shelf.style.height = `${shelf.getBoundingClientRect().height}px`;
    shelf.classList.add("is-anim");
    setPhase("out");
    timers.current.push(
      window.setTimeout(() => {
        flushSync(() => {
          setShown(next);
          setPhase("in");
        });
        void shelf.offsetHeight;
        shelf.style.height = `${innerRef.current?.getBoundingClientRect().height ?? 0}px`;
        timers.current.push(
          window.setTimeout(() => {
            shelf.style.height = "";
            shelf.classList.remove("is-anim");
          }, 470),
        );
      }, 140),
    );
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && picked) select(null, true);
  };

  const list = tools ? shelfTools(tools, shown) : [];
  const meta = shown ? category(shown) : null;

  return (
    <div className="lp-wrap" onKeyDown={onKey}>
      <div className="lp-sec-head">
        <div>
          <span className="lp-eyebrow lp-rv">
            <span className="lp-live" aria-hidden />
            Live listings
          </span>
          <h2 className="lp-disp lp-rv lp-d1">
            available
            <br />
            right now.
          </h2>
        </div>
        <p className="lp-lead lp-rv lp-d2">
          <b className="lp-num" data-testid="tool-count">
            {tools ? tools.length : "  "}
          </b>{" "}
          tools free in Palmetto Park right now.
        </p>
      </div>

      {tools && tools.length === 0 ? (
        <p className="lp-empty lp-rv">No tools listed yet. Be the first to lend one.</p>
      ) : (
        <>
          <div className="lp-rv">
            <div ref={wrapRef} className="lp-cpwrap">
              <ul ref={rowRef} className={cn("lp-cprow", open && "is-open")} aria-label="Categories with tools" aria-busy={tools ? undefined : true}>
                {tools
                  ? pills.map((p, i) => (
                      <li key={p.key} data-pill="" className={folded && i >= pills.length - folded ? "lp-fold" : undefined}>
                        <button type="button" className="lp-cp" data-cat={p.key} aria-pressed={picked === p.key} aria-controls="lp-shelf" onClick={() => select(p.key)}>
                          {SHORT_LABEL[p.key]}
                          <span className="lp-cpn lp-num" aria-label={`${p.count} free`}>
                            {p.count}
                          </span>
                        </button>
                      </li>
                    ))
                  : slow
                    ? [96, 128, 104, 118].map((w) => (
                        <li key={w}>
                          <span className="lp-cp lp-sk" style={{ width: w }} />
                        </li>
                      ))
                    : null}
                <li ref={moreRef} className={cn("lp-more-li", !folded && "is-idle")}>
                  <button type="button" className="lp-cp lp-cp-more" aria-expanded={open} onClick={toggleMore} tabIndex={folded ? undefined : -1}>
                    <span>{open ? "fewer" : `${folded || 12} more`}</span>
                    <ChevronDown className="lucide" aria-hidden />
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="lp-rv lp-d1">
            <div ref={shelfRef} id="lp-shelf" className={cn("lp-shelf", phase === "on" && "is-on", phase === "out" && "is-out")} aria-live="polite">
              <div ref={innerRef} className="lp-shelf-in">
                {tools ? (
                  meta ? (
                    <span className="lp-sh-lab">
                      <meta.Icon className="lucide" aria-hidden />
                      {SHORT_LABEL[meta.key]} · {list.length} free
                      <button type="button" className="lp-sh-x" aria-label="Back to just listed" onClick={() => select(null, true)}>
                        <X className="lucide" aria-hidden />
                      </button>
                    </span>
                  ) : (
                    <span className="lp-sh-lab">
                      <Sparkles className="lucide" aria-hidden />
                      Just listed
                    </span>
                  )
                ) : null}
                <ul className="lp-tlist" role="list" aria-label="Listed tools">
                  {list.map((t, i) => {
                    const c = category(t.category);
                    return (
                      <li key={t._id} role="listitem" className="lp-ti" style={{ transitionDelay: phase === "on" ? `${i * 40}ms` : undefined }}>
                        <c.Icon className="lucide" aria-hidden />
                        <b>{t.name}</b>
                        <span>{c.label}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>
        </>
      )}

      <div className="lp-avail-foot lp-rv">
        <Link href="/sign-in" className="lp-pill lp-lime lp-big">
          Sign in to lend or borrow
          <span className="lp-arr" aria-hidden>
            <ArrowRight className="lucide" />
          </span>
        </Link>
        <small>
          <EyeOff className="lucide" aria-hidden />
          Lenders and blocks stay private until you sign in.
        </small>
      </div>
    </div>
  );
}
