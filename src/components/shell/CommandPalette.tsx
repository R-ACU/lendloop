"use client";

import { HandHelping, House, Inbox, Package, Search, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { api } from "../../../convex/_generated/api";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Dialog";
import { Thumb } from "@/components/ui/Thumb";
import { category } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { useAppQuery, useSession } from "@/lib/session";

type Entry = { key: string; group: "Tools" | "Neighbours" | "Pages"; label: string; hint?: string; icon: ReactNode; href: string };

const PAGES: { label: string; Icon: LucideIcon; href: string; admin?: boolean }[] = [
  { label: "Browse", Icon: House, href: "/browse" },
  { label: "My listings", Icon: Package, href: "/listings" },
  { label: "My requests", Icon: HandHelping, href: "/requests" },
  { label: "Incoming", Icon: Inbox, href: "/incoming" },
  { label: "Your page", Icon: UserRound, href: "/me" },
  { label: "Admin", Icon: ShieldCheck, href: "/admin", admin: true },
];

/** Ctrl K: jump to a tool, a neighbour or a page. Arrows move, Enter opens, Escape closes. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} label="Search" center={false} panelClassName="palette">
      {open ? <PaletteBody onClose={onClose} /> : null}
    </Modal>
  );
}

function PaletteBody({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { me } = useSession();
  const tools = useAppQuery(api.tools.list, {});
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);

  const entries = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const match = (s: string) => s.toLowerCase().includes(needle);
    const list: Entry[] = [];
    for (const tool of tools ?? []) {
      const c = category(tool.category);
      if (!needle || match(tool.name) || match(c.label)) {
        list.push({
          key: `t:${tool._id}`,
          group: "Tools",
          label: tool.name,
          hint: tool.isMine ? "You" : tool.owner?.firstName,
          icon: <Thumb url={tool.photoUrl} name={tool.name} cat={tool.category} size="sm" />,
          href: `/tools/${tool._id}`,
        });
      }
    }
    const tools5 = list.slice(0, 5);
    const people = new Map<string, Entry>();
    for (const tool of tools ?? []) {
      const owner = tool.owner;
      if (!owner || tool.isMine || people.has(owner._id)) continue;
      if (needle && !match(owner.firstName)) continue;
      const count = (tools ?? []).filter((t) => t.owner?._id === owner._id).length;
      people.set(owner._id, {
        key: `m:${owner._id}`,
        group: "Neighbours",
        label: owner.firstName,
        hint: `${count} tool${count === 1 ? "" : "s"}`,
        icon: <Avatar member={owner} size="sm" alt="" />,
        href: `/members/${owner._id}`,
      });
    }
    const pages = PAGES.filter((p) => (!p.admin || me?.role === "admin") && (!needle || match(p.label))).map(
      (p): Entry => ({
        key: `p:${p.href}`,
        group: "Pages",
        label: p.label,
        icon: (
          <span className="icirc">
            <p.Icon className="lucide" aria-hidden />
          </span>
        ),
        href: p.href,
      }),
    );
    return [...tools5, ...Array.from(people.values()).slice(0, 3), ...pages];
  }, [q, tools, me?.role]);

  const current = Math.min(index, Math.max(0, entries.length - 1));
  const go = (entry: Entry | undefined) => {
    if (!entry) return;
    onClose();
    router.push(entry.href);
  };

  let lastGroup = "";
  return (
    <>
      <div className="pal-in">
        <Search className="lucide" aria-hidden />
        <input
          data-autofocus
          value={q}
          placeholder="Search tools, neighbours, pages"
          aria-label="Search"
          aria-controls="pal-list"
          aria-activedescendant={entries[current] ? `pal-${current}` : undefined}
          autoComplete="off"
          onChange={(e) => {
            setQ(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setIndex((current + 1) % Math.max(1, entries.length));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setIndex((current - 1 + entries.length) % Math.max(1, entries.length));
            } else if (e.key === "Enter") {
              e.preventDefault();
              go(entries[current]);
            }
          }}
        />
        <kbd>Esc</kbd>
      </div>
      <ul className="pal-list" id="pal-list" role="listbox" aria-label="Results">
        {entries.length === 0 ? <li className="pal-g">No results</li> : null}
        {entries.map((entry, i) => {
          const header = entry.group !== lastGroup ? entry.group : null;
          lastGroup = entry.group;
          return [
            header ? (
              <li key={`g:${header}`} className="pal-g" role="presentation">
                {header}
              </li>
            ) : null,
            <li
              key={entry.key}
              id={`pal-${i}`}
              role="option"
              aria-selected={i === current}
              className={cn("pal-i", i === current && "act")}
              onMouseMove={() => i !== current && setIndex(i)}
              onClick={() => go(entry)}
            >
              {entry.icon}
              {entry.label}
              {entry.hint ? <small>{entry.hint}</small> : null}
            </li>,
          ];
        })}
      </ul>
    </>
  );
}
