/* eslint-disable @next/next/no-img-element -- photos come from Convex storage URLs */
import { category, type Category } from "@/lib/categories";
import { cn } from "@/lib/cn";

/** Small rounded photo of a tool; the category icon when it has no photo. */
export function Thumb({
  url,
  name,
  cat,
  size,
  className,
}: {
  url: string | null | undefined;
  name: string;
  cat?: Category;
  size?: "sm" | "lg";
  className?: string;
}) {
  const Icon = cat ? category(cat).Icon : null;
  return (
    <span className={cn("thumb", size, className)}>
      {url ? (
        <img src={url} alt={name} loading="lazy" draggable={false} />
      ) : (
        <span className="ph-empty" role="img" aria-label={name}>
          {Icon ? <Icon className="lucide" /> : null}
        </span>
      )}
    </span>
  );
}
