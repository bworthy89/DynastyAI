import type { Row } from "../parser/load-table.js";
import type { Team } from "./types.js";

const isZeroRef = (v: unknown) => typeof v === "string" && /^0*$/.test(v);

/** The raw Team record for the user-controlled team (non-zero UserCharacter). */
export function findUserTeamRow(teamRows: Row[]): Row {
  const row = teamRows.find((r) => r.UserCharacter && !isZeroRef(r.UserCharacter));
  if (!row) throw new Error("No user-controlled team found (no non-zero UserCharacter).");
  return row;
}

export function findUserTeam(teamRows: Row[]): Team {
  const row = findUserTeamRow(teamRows);
  return { teamIndex: Number(row.TeamIndex), name: String(row.DisplayName ?? row.LongName) };
}
