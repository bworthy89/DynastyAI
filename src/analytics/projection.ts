import type { Player } from "../domain/types.js";

const NEXT: Record<Player["schoolYear"], Player["schoolYear"] | null> = {
  Freshman: "Sophomore", Sophomore: "Junior", Junior: "Senior", Senior: null,
};

/** Returning roster one year later: seniors graduate, everyone else advances.
 *  Does NOT add incoming recruits (v1 scope). */
export function advanceYear(roster: Player[]): Player[] {
  return roster.flatMap((p) => {
    const sy = NEXT[p.schoolYear];
    return sy ? [{ ...p, schoolYear: sy }] : [];
  });
}
