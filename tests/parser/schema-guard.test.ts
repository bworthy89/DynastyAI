import { describe, it, expect } from "vitest";
import { loadBundledSchema } from "../../src/parser/schema-catalog.js";
import { HEALTHY_INJURY_STATUSES } from "../../src/analytics/snapshot.js";
import { DEV_VALUE } from "../../src/analytics/recruiting-config.js";
import { PLAYED_GAME_STATUSES } from "../../src/analytics/schedule.js";
import { SCHOLARSHIP_ACTIVE_STATUSES } from "../../src/analytics/gm-plan.js";

// The guard: every enum value the engine branches on must be a REAL member of the
// corresponding enum in the schema that madden-franchise actually decodes with
// (bundled in node_modules). This catches the "value reverse-engineered by
// elimination, never checked against the schema" bug class — the root cause of the
// InjuryStatus / TraitDevelopment / GameStatus / ScholarshipStatus mismaps found
// on 2026-07-21. It needs no save file, so it runs in CI. See
// docs/plans/2026-07-21-save-parsing-research.md.

const schema = loadBundledSchema();

const ENUM_ASSUMPTIONS: Array<{ table: string; field: string; values: string[]; source: string }> = [
  { table: "Player", field: "InjuryStatus", values: [...HEALTHY_INJURY_STATUSES], source: "snapshot HEALTHY_INJURY_STATUSES" },
  { table: "Player", field: "TraitDevelopment", values: Object.keys(DEV_VALUE), source: "recruiting-config DEV_VALUE" },
  { table: "SeasonGame", field: "GameStatus", values: [...PLAYED_GAME_STATUSES], source: "schedule PLAYED_GAME_STATUSES" },
  { table: "UserRecruitTarget", field: "ScholarshipStatus", values: [...SCHOLARSHIP_ACTIVE_STATUSES], source: "gm-plan SCHOLARSHIP_ACTIVE_STATUSES" },
];

describe("schema guard — engine enum assumptions match the bundled CFB27 schema", () => {
  for (const a of ENUM_ASSUMPTIONS) {
    it(`${a.source}: every value is a real ${a.table}.${a.field} member`, () => {
      const members = schema.enumMembers(a.table, a.field);
      expect(members, `${a.table}.${a.field} should be an enum in the schema`).not.toBeNull();
      for (const v of a.values) expect(members).toContain(v);
    });
  }

  it("critical field names the engine reads still exist in the schema", () => {
    const fields: Array<[string, string]> = [
      ["Player", "OverallRating"],
      ["Player", "Position"],
      ["Player", "InjuryStatus"],
      ["Player", "TraitDevelopment"],
      ["Recruit", "RecruitStage"],
      ["UserRecruitTarget", "ScholarshipStatus"],
      ["SeasonGame", "GameStatus"],
      ["SeasonInfo", "CurrentStage"],
    ];
    for (const [t, f] of fields) expect(schema.hasField(t, f), `${t}.${f} missing from schema`).toBe(true);
  });
});
