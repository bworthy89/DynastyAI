import { describe, it, expect } from "vitest";
import { buildTableIndex } from "../../src/parser/table-resolver.js";
import { loadRecords } from "../../src/parser/load-table.js";

describe("loadRecords", () => {
  const idx = buildTableIndex("tests/fixtures/save-export");
  it("loads non-empty records for a table by uniqueId", () => {
    const players = loadRecords(idx, 1612938518);
    expect(players.length).toBe(85);
    expect(players.every((r) => r._isEmpty === false)).toBe(true);
    expect(players[0]).toHaveProperty("OverallRating");
  });
});
