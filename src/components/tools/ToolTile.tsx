"use client";

/* eslint-disable @next/next/no-img-element -- photos come from Convex storage URLs */
import { ArrowUpRight, BadgeCheck, Pencil, Repeat2, Trash2 } from "lucide-react";
import Link from "next/link";
import type { Id } from "../../../convex/_generated/dataModel";
import { Avatar, type AvatarMember } from "@/components/ui/Avatar";
import { PhotoPill, type AvailabilityView } from "@/components/ui/Pills";
import { useEnter } from "@/lib/motion";
import { category, type Category } from "@/lib/categories";
import { cn } from "@/lib/cn";

export type TileTool = {
  _id: Id<"tools">;
  name: string;
  category: Category;
  photoUrl: string | null;
  availability: AvailabilityView;
  owner?: (AvatarMember & { _id: Id<"users">; trustedLender: boolean }) | null;
  isMine?: boolean;
  timesLent?: number;
};

/** Photo-first tool card: status and lender on the photo, a round arrow that turns on hover. */
export function ToolTile({
  tool,
  delay = 0,
  showLender = true,
  showCount = false,
  onEdit,
  onDelete,
  selected,
}: {
  tool: TileTool;
  delay?: number;
  showLender?: boolean;
  showCount?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  selected?: boolean;
}) {
  const ref = useEnter<HTMLElement>("rise", delay);
  const c = category(tool.category);
  const owner = tool.owner;
  return (
    <article ref={ref} className={cn("tile", selected && "selected")}>
      <Link href={`/tools/${tool._id}`} style={{ display: "block", borderRadius: 24 }}>
        <div className="photo">
          <div className="clip">
            {tool.photoUrl ? (
              <img src={tool.photoUrl} alt="" loading="lazy" draggable={false} />
            ) : (
              <span className="ph-empty">
                <c.Icon className="lucide" style={{ width: 40, height: 40 }} />
              </span>
            )}
          </div>
          <PhotoPill availability={tool.availability} />
          {showLender && owner ? (
            <span className="lender">
              <Avatar member={owner} alt="" />
              <span className="nmx">{tool.isMine ? "You" : owner.firstName}</span>
              {owner.trustedLender ? <BadgeCheck className="lucide" aria-label="Trusted Lender" /> : null}
            </span>
          ) : null}
        </div>
        <div className="body">
          <div className="t">
            <div className="nm">{tool.name}</div>
            {showCount ? (
              <div className="stat-l">
                <Repeat2 className="lucide" aria-hidden />
                Lent {tool.timesLent ?? 0} time{tool.timesLent === 1 ? "" : "s"}
              </div>
            ) : (
              <div className="ct">
                <c.Icon className="lucide" aria-hidden />
                {c.label}
              </div>
            )}
          </div>
          <span className={cn("go", tool.availability.state !== "available" && "dis")} aria-hidden>
            <ArrowUpRight className="lucide" />
          </span>
        </div>
      </Link>
      {onEdit || onDelete ? (
        <span className="tools" style={{ bottom: "auto", top: 10, right: 10 }}>
          {onEdit ? (
            <button type="button" className="rbtn sm" data-tip="Edit" aria-label={`Edit ${tool.name}`} onClick={onEdit}>
              <Pencil className="lucide" aria-hidden />
            </button>
          ) : null}
          {onDelete ? (
            <button type="button" className="rbtn sm danger" data-tip="Delete" aria-label={`Delete ${tool.name}`} onClick={onDelete}>
              <Trash2 className="lucide" aria-hidden />
            </button>
          ) : null}
        </span>
      ) : null}
    </article>
  );
}
