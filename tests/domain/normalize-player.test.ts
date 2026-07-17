import { describe, it, expect } from "vitest";
import { buildTableIndex } from "../../src/parser/table-resolver.js";
import { loadRecords } from "../../src/parser/load-table.js";
import { rosterForTeam } from "../../src/domain/normalize-player.js";

describe("rosterForTeam", () => {
  const idx = buildTableIndex("tests/fixtures/save-export");
  const players = loadRecords(idx, 1612938518);
  const roster = rosterForTeam(players, 27);
  it("returns the 85-man FSU roster as clean Player objects", () => {
    expect(roster.length).toBe(85);
    const duce = roster.find((p) => p.lastName === "Robinson" && p.position === "WR");
    expect(duce?.overall).toBe(92);
    expect(duce?.schoolYear).toBe("Senior");
  });
});
