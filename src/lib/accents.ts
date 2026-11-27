import type { Accent } from "../../convex/lib/validators";

export type { Accent };

/** Member page accents, cool set only. Teal is the app accent. */
export const ACCENTS: { key: Accent; label: string }[] = [
  { key: "teal", label: "Teal" },
  { key: "blue", label: "Blue" },
  { key: "indigo", label: "Indigo" },
  { key: "green", label: "Green" },
  { key: "violet", label: "Violet" },
];

/** CSS class that re-tints a page; teal needs none. */
export function accentClass(accent: Accent | undefined | null): string {
  return accent && accent !== "teal" ? `pa-${accent}` : "";
}
