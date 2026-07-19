import type { Row } from "../parser/load-table.js";
import type { Player } from "./types.js";

export function rosterForTeam(playerRows: Row[], teamIndex: number): Player[] {
  return playerRows
    .filter((r) => Number(r.TeamIndex) === teamIndex && Number(r.OverallRating) > 0)
    .map((r) => ({
      row: r._row,
      firstName: String(r.FirstName ?? ""),
      lastName: String(r.LastName ?? ""),
      position: String(r.Position ?? ""),
      overall: Number(r.OverallRating),
      schoolYear: r.SchoolYear as Player["schoolYear"],
      redshirt: r.RedshirtStatus as Player["redshirt"],
      dev: r.TraitDevelopment as Player["dev"],
    }));
}
