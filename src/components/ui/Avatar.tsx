/* eslint-disable @next/next/no-img-element -- photos come from Convex storage URLs; Next image optimisation is not used for them */
import type { Accent } from "@/lib/accents";
import { cn } from "@/lib/cn";

export type AvatarMember = { firstName: string; avatarUrl: string | null; accent?: Accent | null };

/** Round profile picture on the member's accent tint; the initial when there is no photo. */
export function Avatar({
  member,
  size,
  className,
  alt,
}: {
  member: AvatarMember | null | undefined;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  alt?: string;
}) {
  const name = member?.firstName ?? "?";
  return (
    <span className={cn("pp", size, className)} data-accent={member?.accent ?? "teal"} aria-hidden={alt === "" ? true : undefined}>
      {member?.avatarUrl ? <img src={member.avatarUrl} alt={alt ?? name} draggable={false} /> : <span aria-label={alt ?? name}>{name.slice(0, 1).toUpperCase()}</span>}
    </span>
  );
}
