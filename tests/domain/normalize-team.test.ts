import { describe, it, expect } from "vitest";
import { buildTableIndex } from "../../src/parser/table-resolver.js";
import { loadRecords } from "../../src/parser/load-table.js";
import { findUserTeam } from "../../src/domain/normalize-team.js";

describe("findUserTeam", () => {
  const idx = buildTableIndex("tests/fixtures/save-export");
  const teams = loadRecords(idx, 3359508968);
  it("identifies the user's team by a non-zero UserCharacter", () => {
    const t = findUserTeam(teams);
    expect(t.name).toBe("Florida State");
    expect(t.teamIndex).toBe(27);
  });
});
