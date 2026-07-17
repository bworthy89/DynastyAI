// Shared status helpers for the Program Almanac.
//
// A health band (Elite … Critical) maps to a color token and an arc glyph. Per
// the tokens.css DATAVIZ RULE a status color is NEVER shown alone — every
// consumer here pairs the color with the status word or an aria-label.

import type { GroupStatus } from "../../../electron/api-types";

/** Ordinal strength of a band, low → high. Used to compare projection windows. */
export const STATUS_RANK: Record<GroupStatus, number> = {
  Critical: 0,
  Thin: 1,
  Adequate: 2,
  Good: 3,
  Elite: 4,
};

interface StatusMeta {
  /** CSS custom property holding this band's color (from tokens.css). */
  cssVar: string;
  /** Arc glyph: ▲ rising, ● holding, ▼ eroding. Always rendered with a label. */
  glyph: string;
}

export const STATUS_META: Record<GroupStatus, StatusMeta> = {
  Elite: { cssVar: "--s-elite", glyph: "▲" },
  Good: { cssVar: "--s-good", glyph: "●" },
  Adequate: { cssVar: "--s-adeq", glyph: "●" },
  Thin: { cssVar: "--s-thin", glyph: "▼" },
  Critical: { cssVar: "--s-crit", glyph: "▼" },
};

/** `var(--s-*)` reference for a band, for inline color / background styling. */
export const statusColor = (s: GroupStatus): string => `var(${STATUS_META[s].cssVar})`;

/** The band's arc glyph character. */
export const statusGlyph = (s: GroupStatus): string => STATUS_META[s].glyph;

const KNOWN = new Set<string>(["Elite", "Good", "Adequate", "Thin", "Critical"]);

/** Narrow a wire `windows` value (typed as bare string) to a GroupStatus. */
export const asStatus = (s: string): GroupStatus => (KNOWN.has(s) ? (s as GroupStatus) : "Critical");
