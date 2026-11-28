"use client";

import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { category } from "@/lib/categories";
import { useDelayed } from "@/lib/motion";

const SHOWN = 18;

/**
 * The listed tools from Convex (`tools.listPublic`): name and category only. No owner, no photo,
 * no location, no availability; those need a sign-in.
 */
export function AvailableList() {
  const tools = useQuery(api.tools.listPublic);
  const slow = useDelayed(tools === undefined);

  if (tools === undefined) {
    return slow ? (
      <ul className="tlist" aria-busy="true" aria-label="Listed tools">
        {Array.from({ length: 9 }, (_, i) => (
          <li key={i} className="trow sk" />
        ))}
      </ul>
    ) : (
      <ul className="tlist" aria-label="Listed tools" />
    );
  }
  if (tools.length === 0) {
    return <p className="alist-empty">No tools listed yet. Be the first to lend one.</p>;
  }
  const rest = tools.length - SHOWN;
  return (
    <>
      <ul className="tlist" aria-label="Listed tools">
        {tools.slice(0, SHOWN).map((tool, i) => {
          const c = category(tool.category);
          return (
            <li key={tool._id} className="trow" style={{ animationDelay: `${Math.min(i, 17) * 30}ms` }}>
              <span className="ic" aria-hidden>
                <c.Icon className="lucide" />
              </span>
              <span className="nm">{tool.name}</span>
              <span className="ct">{c.label}</span>
            </li>
          );
        })}
      </ul>
      {rest > 0 ? <p className="alist-more">+{rest} more after you sign in</p> : null}
    </>
  );
}

/** "18 tools" for the heading, counted live. */
export function ToolCount() {
  const tools = useQuery(api.tools.listPublic);
  return <b className="num">{tools ? tools.length : " "}</b>;
}
