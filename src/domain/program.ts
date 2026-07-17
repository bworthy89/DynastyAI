import type { Row } from "../parser/load-table.js";
import { findUserTeamRow } from "./normalize-team.js";

/** The user program's Dynasty Points economy, read off the Team record.
 *  `spent` is the four allocation lines the in-game Blueprint UI shows;
 *  `income` is where the budget is earned from (the My School grade pillars,
 *  which sum to `budget`). */
export interface ProgramResources {
  budget: number;
  remaining: number;
  rollover: number;
  spent: {
    staff: number;
    facilities: number;
    recruitsNil: number;
    rosterNil: number;
  };
  income: {
    programTraditions: number;
    brandExposure: number;
    conferencePrestige: number;
    stadiumAtmosphere: number;
  };
  coordinatorBudgets: { headCoach: number; oc: number; dc: number };
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function programResources(teamRows: Row[]): ProgramResources {
  const t = findUserTeamRow(teamRows);
  return {
    budget: num(t["ProgramPointBudget"]),
    remaining: num(t["RemainingProgramPoints"]),
    rollover: num(t["RolloverProgramPoints"]),
    spent: {
      staff: num(t["StaffProgramPointsSpent"]),
      facilities: num(t["FacilitiesProgramPointsSpent"]),
      recruitsNil: num(t["RecruitProgramPointsSpent"]),
      rosterNil: num(t["NILProgramPointsSpent"]),
    },
    income: {
      programTraditions: num(t["ProgramTraditionsProgramPoints"]),
      brandExposure: num(t["BrandExposureProgramPoints"]),
      conferencePrestige: num(t["ConferencePrestigeProgramPoints"]),
      stadiumAtmosphere: num(t["StadiumAtmosphereProgramPoints"]),
    },
    coordinatorBudgets: {
      headCoach: num(t["HeadCoachProgramPointBudget"]),
      oc: num(t["OffensiveCoordinatorPointBudget"]),
      dc: num(t["DefensiveCoordinatorPointBudget"]),
    },
  };
}
