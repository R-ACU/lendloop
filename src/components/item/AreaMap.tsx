import { AREA_META, type Area } from "@/lib/areas";
import { cn } from "@/lib/cn";

/** Trees in the park and along the canal: positions on the drawing only. */
const TREES = [
  [58, 52], [80, 66], [62, 84], [100, 48], [118, 74], [92, 96], [70, 118], [126, 110],
  [70, 310], [104, 306], [520, 306], [554, 310], [588, 306],
];

/** Labels that would sit on the park or the lake move beside it. */
const LABEL_X: Partial<Record<Area, number>> = { north_palms: 203, lake_loop: 372, canal_side: 320 };

/**
 * Hand-drawn map of the fictional Palmetto Park: six blocks, streets between them, a canal,
 * the lake and a park. It shows only which block a lender is in, never a street or a point,
 * and loads nothing from a map server.
 */
export function AreaMap({ highlight, you, className }: { highlight: Area | null; you?: Area | null; className?: string }) {
  return (
    <svg className={cn("amap", className)} viewBox="0 0 640 400" role="img" aria-label={highlight ? `Map of Palmetto Park, ${AREA_META.find((a) => a.key === highlight)?.label} highlighted` : "Map of Palmetto Park"}>
      <rect className="amap-street" x="0" y="0" width="640" height="400" rx="28" />
      {AREA_META.map((a) => (
        <g key={a.key} className={cn("amap-block", a.key === highlight && "on")} data-tip={a.label}>
          <rect x={a.x} y={a.y} width={a.w} height={a.h} rx="18" />
          {/* alleys: two soft lines per block */}
          <line className="amap-alley" x1={a.x + 14} y1={a.y + a.h / 2} x2={a.x + a.w - 14} y2={a.y + a.h / 2} />
          <line className="amap-alley" x1={a.x + a.w / 2} y1={a.y + 14} x2={a.x + a.w / 2} y2={a.y + a.h - 14} />
        </g>
      ))}
      {/* park inside North Palms, lake inside Lake Loop, canal between Old Town and Canal Side */}
      <rect className="amap-park" x="48" y="42" width="96" height="96" rx="16" />
      <ellipse className="amap-water" cx="520" cy="90" rx="62" ry="38" />
      <path className="amap-canal" d="M0 277 C 120 268, 200 286, 320 277 S 520 268, 640 277" />
      {TREES.map(([x, y], i) => (
        <circle key={i} className="amap-tree" cx={x} cy={y} r={i < 8 ? 7 : 5} />
      ))}
      {AREA_META.map((a) => (
        <text key={a.key} className={cn("amap-label", a.key === highlight && "on")} x={LABEL_X[a.key] ?? a.x + a.w / 2} y={a.y + a.h / 2} textAnchor="middle" dominantBaseline="middle">
          {a.label}
        </text>
      ))}
      {you && you !== highlight
        ? (() => {
            const a = AREA_META.find((x) => x.key === you)!;
            return (
              <g className="amap-you" transform={`translate(${LABEL_X[a.key] ?? a.x + a.w / 2} ${a.y + a.h / 2 + 26})`}>
                <rect x="-30" y="-15" width="60" height="30" rx="15" />
                <text textAnchor="middle" dominantBaseline="central">
                  You
                </text>
              </g>
            );
          })()
        : null}
    </svg>
  );
}
